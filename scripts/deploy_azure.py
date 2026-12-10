#!/usr/bin/env python3
"""Upload the protected course bundle using Microsoft's verified deployment client.

This changes the production deployment of an existing Static Web App. It never
prints or saves its deployment token. Provisioning and Entra assignment are
separate operations documented in deploy/README.md.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import tempfile
import urllib.request

from build_production import ROOT, tenant_uuid, validate_public_bundle
from build_api import validate_api_bundle

CLIENT_BUILD = 'a58ffd5ddfced557500b295844f2490acc313951'
CLIENT_SHA256 = '0a3c8166b05fa427ed57386d9ba3d82d4f3f3e4f66fabc26c1f934fa705458fa'
CLIENT_URL = ('https://swalocaldeployv2-bndtgugjgqc3dhdx.b01.azurefd.net/downloads/'
              + CLIENT_BUILD + '/linux/StaticSitesClient')
ARM_API_VERSION = '2025-03-01'


def az_json(executable, args):
    result = subprocess.run([executable, *args, '--output', 'json'], text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or 'Azure command failed.')
    return json.loads(result.stdout)


def deployment_client(cache):
    if platform.system() != 'Linux' or platform.machine() not in {'x86_64', 'amd64'}:
        raise ValueError('This pinned client supports Linux x64; use the official SWA CLI on other platforms.')
    target = cache / CLIENT_BUILD / 'StaticSitesClient'
    target.parent.mkdir(parents=True, exist_ok=True)
    if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == CLIENT_SHA256:
        return target
    with urllib.request.urlopen(CLIENT_URL, timeout=60) as response:
        data = response.read()
    if hashlib.sha256(data).hexdigest() != CLIENT_SHA256:
        raise ValueError('Deployment client checksum mismatch; refusing execution.')
    target.write_bytes(data)
    target.chmod(0o755)
    return target


def function_resource_id(value, subscription):
    match = re.fullmatch(r'/subscriptions/([^/]+)/resourceGroups/([^/?#]+)/providers/Microsoft\.Web/sites/([^/?#]+)',
                         value or '', re.IGNORECASE)
    if not match or tenant_uuid(match.group(1)) != subscription:
        raise ValueError('Provide an exact Function App resource ID in the selected subscription (not a slot).')
    return value


def validate_linked_backend(site, function_app, registrations, auth_settings, expected_resource_id):
    """Require both an exact SWA link and a backend that rejects direct anonymous calls."""
    if function_app.get('id', '').lower() != expected_resource_id.lower():
        raise ValueError('Function App readback differs from the requested linked resource.')
    if isinstance(registrations, dict):
        registrations = registrations.get('value')
    if not isinstance(registrations, list) or len(registrations) != 1:
        raise ValueError('The Static Web App must have exactly one registered Function App backend.')
    linked = registrations[0]
    linked_properties = linked.get('properties', linked)
    linked_id = linked_properties.get('backendResourceId')
    if not isinstance(linked_id, str) or linked_id.lower() != expected_resource_id.lower():
        raise ValueError('The Static Web App is not linked to the requested Function App.')
    if linked_properties.get('provisioningState') != 'Succeeded':
        raise ValueError('The Function App backend link has not finished provisioning successfully.')
    if linked_properties.get('routingPath') not in (None, '/api'):
        raise ValueError('The linked backend must use the default /api routing path.')
    app_properties = function_app.get('properties', function_app)
    if app_properties.get('httpsOnly') is not True:
        raise ValueError('The linked Function App must require HTTPS.')
    if app_properties.get('publicNetworkAccess') == 'Disabled':
        raise ValueError('The linked Function App must be reachable by the SWA proxy.')
    properties = auth_settings.get('properties', auth_settings)
    if properties.get('platform', {}).get('enabled') is not True:
        raise ValueError('The linked Function App must enforce App Service Authentication v2.')
    validation = properties.get('globalValidation', {})
    if (validation.get('requireAuthentication') is not True or
            validation.get('unauthenticatedClientAction') not in {'Return401', 'Return403'} or
            validation.get('excludedPaths') not in (None, [])):
        raise ValueError('The linked Function App must deny unauthenticated requests without path exclusions.')
    if properties.get('httpSettings', {}).get('requireHttps') is not True:
        raise ValueError('Backend authentication must require HTTPS.')
    providers = properties.get('identityProviders', {})
    swa = providers.get('azureStaticWebApps', {})
    if swa.get('enabled') is not True:
        raise ValueError('The Azure Static Web Apps (Linked) identity provider must be enabled.')
    # Fail closed on any other binding shape. The link-generated readback must
    # identify this SWA's default hostname, never an arbitrary caller-supplied ID.
    if swa.get('registration', {}).get('clientId') != site['defaultHostname']:
        raise ValueError('The backend identity provider is not bound to this Static Web App default hostname.')
    for name, provider in providers.items():
        if name == 'azureStaticWebApps':
            continue
        if name == 'customOpenIdConnectProviders':
            if provider and any(not isinstance(item, dict) or item.get('enabled') is not False
                                for item in provider.values()):
                raise ValueError('Additional backend OpenID providers must be disabled.')
        elif provider and (not isinstance(provider, dict) or provider.get('enabled') is not False):
            raise ValueError(f'Additional backend identity provider must be disabled: {name}')


def backend_upload_settings(backend, api_output):
    if backend == 'managed':
        return {'API_LOCATION': str(api_output), 'FUNCTION_LANGUAGE': 'node', 'FUNCTION_LANGUAGE_VERSION': '22'}
    if backend == 'linked':
        return {'API_LOCATION': ''}
    raise ValueError('Backend must be managed or linked.')


def validate_backend_mode(site, backend):
    properties = site.get('properties') or {}
    if backend == 'managed' and (site.get('linkedBackends') or properties.get('linkedBackends')):
        raise ValueError('This Static Web App already has a linked backend; use --backend linked, not a managed API upload.')


def read_function_settings(executable, function_id):
    # This ARM list operation is read-only despite using POST. The CLI's
    # functionapp config appsettings list command does not accept --ids.
    url = (f'https://management.azure.com{function_id}/config/appsettings/list'
           f'?api-version={ARM_API_VERSION}')
    response = az_json(executable, ['rest', '--method', 'POST', '--url', url])
    if not isinstance(response, dict) or not isinstance(response.get('properties'), dict):
        raise ValueError('Function App settings readback is not an ARM properties object.')
    return response['properties']


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--subscription-id', required=True)
    parser.add_argument('--resource-group', required=True)
    parser.add_argument('--site-name', required=True)
    parser.add_argument('--tenant-id', required=True)
    parser.add_argument('--backend', choices=['managed', 'linked'], default='managed',
                        help='Managed Functions upload (default), or frontend-only upload for a verified linked Function App.')
    parser.add_argument('--function-resource-id', help='Exact existing Function App resource ID; required only with --backend linked.')
    parser.add_argument('--az', default='/workspace/azure-tools/az' if Path('/workspace/azure-tools/az').exists() else shutil.which('az'))
    parser.add_argument('--client-cache', default='/tmp/iaisc2-deploy-client')
    args = parser.parse_args()
    if not args.az:
        parser.error('Azure CLI is required; provide --az.')
    tenant = tenant_uuid(args.tenant_id)
    subscription = tenant_uuid(args.subscription_id)
    if args.backend == 'linked':
        function_id = function_resource_id(args.function_resource_id, subscription)
    elif args.function_resource_id:
        parser.error('--function-resource-id is only valid with --backend linked.')
    output = ROOT / 'dist'
    validate_public_bundle(output)
    api_output = ROOT / 'api-dist'
    if args.backend == 'managed':
        validate_api_bundle(api_output)
    config = json.loads((output / 'staticwebapp.config.json').read_text())
    expected_issuer = f'https://login.microsoftonline.com/{tenant}/v2.0'
    registration = config['auth']['identityProviders']['azureActiveDirectory']['registration']
    if registration['openIdIssuer'] != expected_issuer:
        raise ValueError('Built bundle has a different identity tenant.')
    if config['routes'][-1] != {'route': '/*', 'allowedRoles': ['authenticated']}:
        raise ValueError('Built bundle must protect all course routes.')
    account = az_json(args.az, ['account', 'show', '--subscription', subscription])
    if account['id'] != subscription or account['tenantId'] != tenant:
        raise ValueError('Azure account and deployment tenant do not match.')
    scope = ['--name', args.site_name, '--resource-group', args.resource_group, '--subscription', subscription]
    site = az_json(args.az, ['staticwebapp', 'show', *scope])
    validate_backend_mode(site, args.backend)
    if site['sku']['name'] != 'Standard':
        raise ValueError('Tenant-specific authentication requires a Standard Static Web App.')
    settings = az_json(args.az, ['staticwebapp', 'appsettings', 'list', *scope]).get('properties', {})
    for key in ['AZURE_CLIENT_ID', 'OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID']:
        if not settings.get(key):
            raise ValueError(f'Missing required Azure application setting: {key}')
    if args.backend == 'linked':
        function_app = az_json(args.az, ['functionapp', 'show', '--ids', function_id])
        # Current Azure links are persisted in linkedBackends, even when created
        # through legacy functions-link. Its legacy collection can remain empty.
        registrations_url = (f"https://management.azure.com{site['id']}/linkedBackends"
                             f'?api-version={ARM_API_VERSION}')
        registrations = az_json(args.az, ['rest', '--method', 'GET', '--url', registrations_url])
        auth_url = f'https://management.azure.com{function_id}/config/authsettingsV2?api-version={ARM_API_VERSION}'
        auth_settings = az_json(args.az, ['rest', '--method', 'GET', '--url', auth_url])
        validate_linked_backend(site, function_app, registrations, auth_settings, function_id)
        settings = read_function_settings(args.az, function_id)
    for key in ['COSMOS_ENDPOINT', 'COSMOS_KEY', 'COSMOS_DATABASE', 'COSMOS_CONTAINER',
                'COURSE_TENANT_ID', 'COURSE_SITE_ID', 'COURSE_ORIGIN']:
        if not settings.get(key):
            raise ValueError(f'Missing required Azure application setting: {key}')
    if settings['COURSE_TENANT_ID'] != tenant:
        raise ValueError('The progress API has a different identity tenant.')
    if settings['COURSE_SITE_ID'].lower() != site['id'].lower():
        raise ValueError('The progress API is configured for a different Static Web App resource.')
    if settings['COURSE_ORIGIN'] != f"https://{site['defaultHostname']}":
        raise ValueError('The progress API origin does not match the deployed site.')
    secret_bytes = settings['COSMOS_KEY'].encode()
    for path in output.rglob('*'):
        if path.is_file() and secret_bytes in path.read_bytes():
            raise ValueError('A Cosmos credential was found in the frontend artifact; refusing deployment.')
    client = deployment_client(Path(args.client_cache))
    secrets = az_json(args.az, ['staticwebapp', 'secrets', 'list', *scope])
    token = secrets['properties']['apiKey']
    env = os.environ.copy()
    env.update({
        'DEPLOYMENT_ACTION': 'upload', 'DEPLOYMENT_PROVIDER': 'SwaCli',
        'REPOSITORY_BASE': str(ROOT), 'APP_LOCATION': str(output),
        'CONFIG_FILE_LOCATION': str(output),
        'SKIP_APP_BUILD': 'true', 'SKIP_API_BUILD': 'true',
        'DEPLOYMENT_TOKEN': token, 'VERBOSE': 'false',
        'SWA_RUNTIME_CONFIG_LOCATION': str(output),
        'SWA_RUNTIME_CONFIG': str(output / 'staticwebapp.config.json'),
        'SWA_CLI_VERSION': '2.1.0', 'SWA_CLI_DEPLOY_DRY_RUN': 'false',
        'DOTNET_BUNDLE_EXTRACT_BASE_DIR': str(Path(tempfile.gettempdir()) / 'iaisc2-dotnet'),
        'DOTNET_CLI_TELEMETRY_OPTOUT': '1',
    })
    for key in ['API_LOCATION', 'FUNCTION_LANGUAGE', 'FUNCTION_LANGUAGE_VERSION']:
        env.pop(key, None)
    env.update(backend_upload_settings(args.backend, api_output))
    env.pop('DEPLOYMENT_ENVIRONMENT', None)
    label = 'protected course and managed progress API' if args.backend == 'managed' else 'protected course only; linked API is deployed separately'
    print(f"Uploading {label} to https://{site['defaultHostname']}", flush=True)
    with tempfile.TemporaryDirectory(prefix='iaisc2-upload-') as working:
        process = subprocess.Popen([str(client)], cwd=working, env=env, stdout=subprocess.PIPE,
                                   stderr=subprocess.STDOUT, text=True)
        for line in process.stdout:
            print(line.replace(token, '[REDACTED]'), end='', flush=True)
        result = process.wait()
    if result:
        raise SystemExit(result)
    print(f"Deployment client completed. Verify live access at https://{site['defaultHostname']}/prototype/")


if __name__ == '__main__':
    main()
