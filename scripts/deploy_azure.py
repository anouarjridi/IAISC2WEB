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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--subscription-id', required=True)
    parser.add_argument('--resource-group', required=True)
    parser.add_argument('--site-name', required=True)
    parser.add_argument('--tenant-id', required=True)
    parser.add_argument('--az', default='/workspace/azure-tools/az' if Path('/workspace/azure-tools/az').exists() else shutil.which('az'))
    parser.add_argument('--client-cache', default='/tmp/iaisc2-deploy-client')
    args = parser.parse_args()
    if not args.az:
        parser.error('Azure CLI is required; provide --az.')
    tenant = tenant_uuid(args.tenant_id)
    subscription = tenant_uuid(args.subscription_id)
    output = ROOT / 'dist'
    validate_public_bundle(output)
    api_output = ROOT / 'api-dist'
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
    if site['sku']['name'] != 'Standard':
        raise ValueError('Tenant-specific authentication requires a Standard Static Web App.')
    settings = az_json(args.az, ['staticwebapp', 'appsettings', 'list', *scope]).get('properties', {})
    for key in ['AZURE_CLIENT_ID', 'OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID',
                'COSMOS_ENDPOINT', 'COSMOS_KEY', 'COSMOS_DATABASE', 'COSMOS_CONTAINER',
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
        'CONFIG_FILE_LOCATION': str(output), 'API_LOCATION': str(api_output),
        'FUNCTION_LANGUAGE': 'node', 'FUNCTION_LANGUAGE_VERSION': '22',
        'SKIP_APP_BUILD': 'true', 'SKIP_API_BUILD': 'true',
        'DEPLOYMENT_TOKEN': token, 'VERBOSE': 'false',
        'SWA_RUNTIME_CONFIG_LOCATION': str(output),
        'SWA_RUNTIME_CONFIG': str(output / 'staticwebapp.config.json'),
        'SWA_CLI_VERSION': '2.1.0', 'SWA_CLI_DEPLOY_DRY_RUN': 'false',
        'DOTNET_BUNDLE_EXTRACT_BASE_DIR': str(Path(tempfile.gettempdir()) / 'iaisc2-dotnet'),
        'DOTNET_CLI_TELEMETRY_OPTOUT': '1',
    })
    env.pop('DEPLOYMENT_ENVIRONMENT', None)
    print(f"Uploading protected course and progress API to https://{site['defaultHostname']}", flush=True)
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
