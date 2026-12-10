#!/usr/bin/env python3
"""Check anonymous protection and the Entra redirect without using learner credentials."""
import argparse
import base64
import concurrent.futures
import http.cookiejar
import json
from pathlib import Path
import urllib.error
import urllib.parse
import urllib.request
from uuid import UUID


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(opener, url):
    try:
        response = opener.open(url, timeout=25)
    except urllib.error.HTTPError as error:
        response = error
    body = response.read()
    return response.code, response.headers.get('Location', ''), body


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', required=True)
    parser.add_argument('--tenant-id', required=True)
    parser.add_argument('--client-id', required=True)
    args = parser.parse_args()
    base = args.url.rstrip('/')
    site = urllib.parse.urlparse(base)
    assert site.scheme == 'https' and site.hostname and not site.username and not site.query and not site.fragment
    tenant, client = str(UUID(args.tenant_id)), str(UUID(args.client_id))
    paths = ['/', '/prototype/', '/content/catalog.json', '/content/lessons/1.1.1.json',
             '/content/lessons/1.2.9.json', '/content/figures/1.2.9-1.svg']

    def check(path):
        status, location, body = get(urllib.request.build_opener(NoRedirect()), base + path)
        assert status == 302 and urllib.parse.urlparse(location).path == '/.auth/login/aad', (path, status)
        assert not any(marker in body for marker in [b'"domains"', b'"sections"', b'<svg']), path
        return {'path': path, 'status': status, 'protected': True}

    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        checks = list(pool.map(check, paths))
    # The edge must reject an unsigned caller even if it supplies plausible
    # platform identity headers. The function header is not a public credential.
    forged = base64.b64encode(json.dumps({
        'identityProvider': 'aad', 'userId': '0' * 32,
        'userDetails': 'synthetic-access-check', 'userRoles': ['authenticated'],
    }).encode()).decode()
    api_checks = []
    for headers in [{}, {'x-ms-client-principal': forged}]:
        request = urllib.request.Request(base + '/api/progress', headers=headers)
        status, location, body = get(urllib.request.build_opener(NoRedirect()), request)
        assert status in {302, 401, 403}, ('Anonymous API access', status)
        if status == 302:
            assert urllib.parse.urlparse(location).path == '/.auth/login/aad'
        assert not any(marker in body for marker in [b'"lessons"', b'"quizzes"', b'"learnerKey"'])
        api_checks.append({'forgedPrincipal': bool(headers), 'status': status, 'rejected': True})
    for provider in ['github', 'twitter']:
        status, _, _ = get(urllib.request.build_opener(NoRedirect()), base + '/.auth/login/' + provider)
        assert status == 404, (provider, status)
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar), NoRedirect())
    url = base + '/.auth/login/aad'
    for _ in range(5):
        status, location, _ = get(opener, url)
        assert status == 302 and location, ('Sign-in redirect', status)
        target = urllib.parse.urlparse(urllib.parse.urljoin(url, location))
        if target.hostname == 'login.microsoftonline.com':
            query = urllib.parse.parse_qs(target.query)
            assert target.path == f'/{tenant}/oauth2/v2.0/authorize'
            assert query.get('client_id') == [client]
            assert query.get('redirect_uri') == [base + '/.auth/login/aad/callback']
            break
        assert target.scheme == 'https' and target.hostname == site.hostname, 'Unexpected redirect destination'
        url = target.geturl()
    else:
        raise AssertionError('Sign-in did not reach the tenant authorization endpoint')
    result = {'passed': True, 'site': base, 'protectedPaths': checks,
              'anonymousApiChecks': api_checks,
              'otherProvidersBlocked': True, 'tenantRedirectVerified': True,
              'authenticatedCourseView': 'Requires an assigned user to sign in interactively.'}
    output = Path(__file__).resolve().parents[1] / 'test-results/production-access.json'
    output.parent.mkdir(exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
