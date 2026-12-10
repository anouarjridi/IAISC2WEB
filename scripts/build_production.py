#!/usr/bin/env python3
"""Build the private Azure Static Web Apps course bundle (no Azure mutations)."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import tempfile
from uuid import UUID, uuid4

from validate_course import LessonHTML, validate

ROOT = Path(__file__).resolve().parents[1]
OWNER_FILE = '.iaisc2-build.json'
OWNER = 'iaisc2web-production-builder-v1'
PROTECTED = {'prototype', 'content', 'scripts', 'docs', 'deploy', 'node_modules', 'api'}
ANSWER_FIELDS = {'correctIndex', 'explanation', 'optionExplanations'}


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def tenant_uuid(value):
    try:
        tenant = UUID(value)
    except (ValueError, TypeError, AttributeError) as error:
        raise ValueError('A valid Microsoft Entra tenant UUID is required.') from error
    if tenant.int == 0:
        raise ValueError('The tenant UUID must not be all zeroes.')
    return str(tenant)


def output_path(value):
    requested = Path(value)
    if not requested.is_absolute():
        requested = ROOT / requested
    resolved = requested.resolve()
    if resolved == ROOT or not resolved.is_relative_to(ROOT):
        raise ValueError('Build output must be a dedicated directory below the repository root.')
    relative = resolved.relative_to(ROOT)
    if relative.parts[0] in PROTECTED or relative.parts[0].startswith('.'):
        raise ValueError('Build output cannot replace source, dependencies, or repository metadata.')
    for ancestor in [requested, *requested.parents]:
        if ancestor == ROOT.parent:
            break
        if ancestor.is_symlink():
            raise ValueError('Build output and its parents must not be symbolic links.')
    if resolved.exists() and not resolved.is_dir():
        raise ValueError('Build output is not a directory.')
    return resolved


def check_owned_output(output, owner=OWNER, owner_file=OWNER_FILE):
    """Never erase files that were not generated, or were edited since a build."""
    if not output.exists() or not any(output.iterdir()):
        return
    marker = output / owner_file
    try:
        metadata = json.loads(marker.read_text())
    except (OSError, ValueError) as error:
        raise ValueError(f'Refusing to replace nonempty, unowned output: {output}') from error
    if metadata.get('owner') != owner or not isinstance(metadata.get('files'), dict):
        raise ValueError('Output ownership metadata is invalid.')
    existing = {}
    for path in output.rglob('*'):
        if path.is_symlink():
            raise ValueError('Refusing to replace output containing a symbolic link.')
        if path.is_file() and path != marker:
            existing[path.relative_to(output).as_posix()] = sha256(path)
    if existing != metadata['files']:
        raise ValueError('Output has extra, missing, or modified files; preserve those edits before rebuilding.')


def source_file(relative):
    path = ROOT / relative
    if path.is_symlink() or not path.is_file() or not path.resolve().is_relative_to(ROOT):
        raise ValueError(f'Invalid source asset: {relative}')
    return path


def collect_sources():
    validate()
    catalog = json.loads((ROOT / 'content/catalog.json').read_text())
    files = {'prototype/index.html', 'prototype/app.js', 'prototype/progress.js',
             'prototype/styles.css', 'content/catalog.json'}
    for domain in catalog['domains']:
        for objective in domain['objectives']:
            if objective.get('quizPath'):
                files.add(objective['quizPath'])
            for topic in objective['topics']:
                if not topic.get('lessonPath'):
                    continue
                files.add(topic['lessonPath'])
                lesson = json.loads(source_file(topic['lessonPath']).read_text())
                parser = LessonHTML()
                for section in lesson['sections']:
                    parser.feed(section['html'])
                files.update(path.relative_to(ROOT).as_posix() for path in parser.images)
    for relative in files:
        source_file(relative)
    return sorted(files)


def config_for_tenant(tenant):
    return {
        'routes': [
            {'route': '/.auth/login/github', 'statusCode': 404},
            {'route': '/.auth/login/twitter', 'statusCode': 404},
            {'route': '/' + OWNER_FILE, 'statusCode': 404},
            {'route': '/', 'allowedRoles': ['authenticated'], 'redirect': '/prototype/', 'statusCode': 302},
            {'route': '/*', 'allowedRoles': ['authenticated']},
        ],
        'responseOverrides': {'401': {'statusCode': 302, 'redirect': '/.auth/login/aad'}},
        'platform': {'apiRuntime': 'node:22'},
        'auth': {'identityProviders': {'azureActiveDirectory': {'registration': {
            'openIdIssuer': f'https://login.microsoftonline.com/{tenant}/v2.0',
            'clientIdSettingName': 'AZURE_CLIENT_ID',
            'clientSecretSettingName': 'OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID',
        }}}},
        'globalHeaders': {
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'X-Frame-Options': 'DENY',
            'Referrer-Policy': 'strict-origin-when-cross-origin',
            'Strict-Transport-Security': 'max-age=31536000',
        },
        'mimeTypes': {'.json': 'application/json', '.svg': 'image/svg+xml'},
    }


def production_text(relative, text):
    if relative == 'prototype/index.html':
        old = '<meta name="course-runtime" content="preview">'
        if text.count(old) != 1:
            raise ValueError('The page must declare exactly one preview course-runtime meta element.')
        text = text.replace(old, '<meta name="course-runtime" content="azure">')
    return text


def public_questions(value):
    """Keep the learner prompts/options, leaving all answer material on the API."""
    if isinstance(value, list):
        return [public_questions(item) for item in value]
    if isinstance(value, dict):
        result = {}
        for key, item in value.items():
            if key == 'questions' and isinstance(item, list):
                result[key] = [public_questions({name: field for name, field in question.items()
                                                if name not in ANSWER_FIELDS}) for question in item]
            else:
                result[key] = public_questions(item)
        return result
    return value


def assert_no_answer_keys(value):
    if isinstance(value, list):
        for item in value:
            assert_no_answer_keys(item)
    elif isinstance(value, dict):
        for key, item in value.items():
            if key == 'questions' and isinstance(item, list):
                for question in item:
                    if ANSWER_FIELDS.intersection(question):
                        raise ValueError('Frontend questions contain server-only answer material.')
            assert_no_answer_keys(item)


def validate_public_bundle(output):
    check_owned_output(output)
    sources = collect_sources()
    expected = set(sources) | {'staticwebapp.config.json', 'index.html', OWNER_FILE}
    actual = {path.relative_to(output).as_posix() for path in output.rglob('*') if path.is_file()}
    if actual != expected:
        raise ValueError('Frontend bundle has missing or unapproved files.')
    for relative in sources:
        artifact = output / relative
        if relative.endswith('.json'):
            data = json.loads(artifact.read_text())
            assert_no_answer_keys(data)
            if data != public_questions(json.loads(source_file(relative).read_text())):
                raise ValueError(f'Frontend data differs from the current public course content: {relative}')
        elif relative == 'prototype/index.html':
            if artifact.read_text() != production_text(relative, source_file(relative).read_text()):
                raise ValueError('Frontend runtime mode or HTML is out of date.')
        elif sha256(artifact) != sha256(source_file(relative)):
            raise ValueError(f'Frontend asset differs from the current source: {relative}')
    config = json.loads((output / 'staticwebapp.config.json').read_text())
    try:
        issuer = config['auth']['identityProviders']['azureActiveDirectory']['registration']['openIdIssuer']
        tenant = tenant_uuid(issuer.removeprefix('https://login.microsoftonline.com/').removesuffix('/v2.0'))
    except (KeyError, AttributeError, ValueError) as error:
        raise ValueError('Frontend configuration has no valid tenant-specific identity issuer.') from error
    if config != config_for_tenant(tenant):
        raise ValueError('Frontend configuration differs from the private managed Node 22 deployment policy.')
    return {'files': len(expected), 'clientAnswerKeys': False, 'apiRuntime': 'node:22'}


def publish_bundle(stage, destination, owner=OWNER, owner_file=OWNER_FILE):
    """Atomically replace only an unchanged bundle owned by this builder."""
    metadata = {'owner': owner, 'files': {}}
    for path in sorted(stage.rglob('*')):
        if path.is_symlink():
            raise ValueError('Generated bundles must not contain symbolic links.')
        if path.is_file():
            metadata['files'][path.relative_to(stage).as_posix()] = sha256(path)
    (stage / owner_file).write_text(json.dumps(metadata, indent=2) + '\n')
    check_owned_output(destination, owner, owner_file)
    backup = None
    if destination.exists():
        backup = destination.parent / ('.iaisc2-previous-' + uuid4().hex)
        os.replace(destination, backup)
    try:
        os.replace(stage, destination)
    except OSError:
        if backup is not None:
            os.replace(backup, destination)
        raise
    if backup is not None:
        shutil.rmtree(backup)
    return metadata


def build(tenant_id, output='dist'):
    tenant = tenant_uuid(tenant_id)
    destination = output_path(output)
    check_owned_output(destination)
    sources = collect_sources()
    destination.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='.iaisc2-build-', dir=destination.parent))
    try:
        for relative in sources:
            source, target = source_file(relative), stage / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            if relative in {'prototype/index.html', 'prototype/app.js'}:
                target.write_text(production_text(relative, source.read_text()))
            elif relative.endswith('.json'):
                data = public_questions(json.loads(source.read_text()))
                assert_no_answer_keys(data)
                target.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
            else:
                shutil.copyfile(source, target)
        (stage / 'staticwebapp.config.json').write_text(json.dumps(config_for_tenant(tenant), indent=2) + '\n')
        (stage / 'index.html').write_text('<!doctype html><html lang="en"><head><meta charset="utf-8">'
                                         '<title>AI Security Learning Path</title></head><body>'
                                         '<a href="/prototype/">Open the course</a></body></html>\n')
        metadata = publish_bundle(stage, destination)
        return {'output': str(destination), 'files': len(metadata['files']), 'tenantId': tenant,
                'access': 'Microsoft Entra tenant-specific authentication required',
                'apiRuntime': 'node:22', 'progressPersistence': 'requires configured and deployed progress API',
                'clientAnswerKeys': False}
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tenant-id', required=True, help='Microsoft Entra tenant UUID; never common/organizations.')
    parser.add_argument('--output', default='dist', help='Dedicated output directory under this repository (default: dist).')
    args = parser.parse_args()
    try:
        print(json.dumps(build(args.tenant_id, args.output), indent=2))
    except (ValueError, OSError) as error:
        parser.exit(1, f'Build failed: {error}\n')


if __name__ == '__main__':
    main()
