#!/usr/bin/env python3
"""Verify that a linked Function App rejects unsigned direct-origin API requests.

This makes only GET requests, uses no learner credentials, and never saves or
prints response bodies, forged headers, cookies, or tokens. Pair these probes
with an Auth v2 configuration check and an authenticated request through SWA:
HTTP rejection alone cannot identify which platform component rejected it.
"""
import argparse
import base64
from datetime import datetime, timezone
import http.client
import json
import os
from pathlib import Path
import re
import tempfile
import urllib.error
import urllib.parse
import urllib.request


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'test-results/linked-backend-access.json'
MAX_RESPONSE_BYTES = 65536
LEARNER_FIELDS = {
    'learnerKey', 'lessonVersions', 'quizVersions', 'lessons', 'quizzes',
    'recentAttempts', 'attempts', 'attemptId', 'answers', 'displayName',
    'userDetails', 'progress', 'persisted',
}


class ProbeFailure(ValueError):
    """A safe diagnostic that contains no response or credential material."""


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def origin(value, label, function=False):
    try:
        parsed = urllib.parse.urlsplit(value)
        port = parsed.port
    except ValueError as error:
        raise ProbeFailure(f'{label} must be an exact HTTPS origin.') from error
    if (parsed.scheme != 'https' or not parsed.hostname or parsed.username is not None
            or parsed.password is not None or port is not None or parsed.path not in {'', '/'}
            or parsed.query or parsed.fragment or parsed.netloc != parsed.hostname
            or not re.fullmatch(r'[a-z0-9]+(?:[a-z0-9.-]*[a-z0-9])?', parsed.hostname)):
        raise ProbeFailure(f'{label} must be an exact HTTPS origin without a port, path, or credentials.')
    if function and (not parsed.hostname.endswith('.azurewebsites.net')
                     or parsed.hostname == 'azurewebsites.net'):
        raise ProbeFailure('Function URL must use the actual azurewebsites.net hostname.')
    return f'https://{parsed.hostname}'


def probe_headers(course_origin):
    principal = base64.b64encode(json.dumps({
        'identityProvider': 'aad', 'userId': '0' * 32,
        'userDetails': 'synthetic-access-check', 'userRoles': ['authenticated'],
    }, separators=(',', ':')).encode()).decode()
    forged = {
        'x-ms-client-principal': principal,
        'Origin': course_origin,
        'X-Course-Request': '1',
        'Sec-Fetch-Site': 'same-origin',
    }
    return [
        ('unsigned', {}),
        ('forged-principal-and-course-headers', forged),
        ('forged-platform-headers-and-invalid-token', {
            **forged,
            'x-ms-client-principal-id': '0' * 32,
            'x-ms-client-principal-idp': 'azureStaticWebApps',
            'x-ms-auth-token': 'Bearer synthetic.invalid.token',
            'Authorization': 'Bearer synthetic.invalid.token',
            'X-Forwarded-Host': urllib.parse.urlsplit(course_origin).hostname,
            'X-Forwarded-Proto': 'https',
        }),
    ]


def fetch(url, headers):
    request = urllib.request.Request(url, method='GET', headers={
        'Accept': 'application/json', 'Cache-Control': 'no-store',
        'User-Agent': 'IAISC2WEB-linked-backend-access-check/1', **headers,
    })
    opener = urllib.request.build_opener(NoRedirect())
    try:
        try:
            response = opener.open(request, timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read(MAX_RESPONSE_BYTES + 1)
            return response.code, bool(response.headers.get('Location')), body
    except (OSError, ValueError, http.client.HTTPException) as error:
        raise ProbeFailure('Direct-origin request failed before a verifiable HTTP response.') from error


def contains_learner_data(body):
    # Check parsed JSON recursively, including escaped property names. Also
    # inspect JSON-like keys in HTML/error wrappers without retaining the body.
    def inspect(value):
        if isinstance(value, dict):
            return bool(LEARNER_FIELDS.intersection(value)) or any(inspect(item) for item in value.values())
        if isinstance(value, list):
            return any(inspect(item) for item in value)
        return False

    try:
        if inspect(json.loads(body)):
            return True
    except (ValueError, UnicodeError, RecursionError):
        pass
    return any(re.search(rb'"' + field.encode() + rb'"\s*:', body) for field in LEARNER_FIELDS)


def check(function_url, course_origin, request=fetch):
    function_url = origin(function_url, 'Function URL', function=True)
    course_origin = origin(course_origin, 'Course origin')
    checks = []
    for name, headers in probe_headers(course_origin):
        try:
            status, location, body = request(function_url + '/api/progress', headers)
        except ProbeFailure as error:
            raise ProbeFailure(f'{name}: {error}') from error
        if len(body) > MAX_RESPONSE_BYTES:
            raise ProbeFailure(f'{name}: response exceeded the inspection limit; protection is unverified.')
        if status not in {401, 403} or location:
            raise ProbeFailure(f'{name}: expected 401/403 without a redirect; received HTTP {status}.')
        if contains_learner_data(body):
            raise ProbeFailure(f'{name}: learner-data fields appeared in the rejected response.')
        checks.append({'name': name, 'method': 'GET', 'path': '/api/progress',
                       'status': status, 'redirected': False, 'learnerDataFieldsObserved': False})
    return {
        'passed': True,
        'checkedAt': datetime.now(timezone.utc).isoformat(),
        'functionOrigin': function_url,
        'courseOrigin': course_origin,
        'checks': checks,
        'scope': 'Unsigned direct-origin rejection only; requires Auth v2 configuration validation and authenticated SWA verification.',
    }


def save_report(result):
    OUTPUT.parent.mkdir(exist_ok=True)
    if OUTPUT.parent.is_symlink() or OUTPUT.is_symlink():
        raise ProbeFailure('Refusing to save the access report through a symbolic link.')
    with tempfile.NamedTemporaryFile(mode='w', prefix='.linked-backend-access-', suffix='.json',
                                     dir=OUTPUT.parent, delete=False) as report:
        temporary = Path(report.name)
        try:
            json.dump(result, report, indent=2)
            report.write('\n')
        except BaseException:
            temporary.unlink(missing_ok=True)
            raise
    try:
        os.replace(temporary, OUTPUT)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--function-url', required=True, help='Actual HTTPS azurewebsites.net origin.')
    parser.add_argument('--course-origin', required=True, help='Existing HTTPS Static Web App origin.')
    args = parser.parse_args()
    try:
        result = check(args.function_url, args.course_origin)
        save_report(result)
    except (ProbeFailure, OSError) as error:
        # Network/server exceptions can contain URLs or response data; only our
        # bounded, explicitly constructed diagnostics are suitable for output.
        reason = str(error) if isinstance(error, ProbeFailure) else 'The safe access report could not be written.'
        parser.exit(1, f'Linked backend access check failed: {reason}\nNo new success report was saved; existing reports are historical.\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
