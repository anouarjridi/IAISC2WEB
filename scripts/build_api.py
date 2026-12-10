#!/usr/bin/env python3
"""Package the managed Node 22 Functions API and its server-only course manifest."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

from build_production import ROOT, check_owned_output, output_path, publish_bundle, sha256, source_file
from validate_course import validate, validate_questions

API_OWNER_FILE = '.iaisc2-api-build.json'
API_OWNER = 'iaisc2web-api-builder-v1'
DEPENDENCIES = {'@azure/functions': '4.17.1', '@azure/cosmos': '4.10.3'}
REQUIRED_RUNTIME = ['src/functions.cjs', 'src/http.cjs', 'src/service.cjs', 'src/repository.cjs', 'src/errors.cjs']


def runtime_sources():
    runtime = sorted(path.relative_to(ROOT / 'api').as_posix() for path in (ROOT / 'api/src').rglob('*.cjs'))
    if not set(REQUIRED_RUNTIME).issubset(runtime):
        raise ValueError('The API runtime source files are incomplete.')
    for relative in runtime:
        source_file('api/' + relative)
    return runtime


def validate_manifest(path):
    manifest = json.loads(path.read_text())
    if not manifest.get('courseVersion') or not isinstance(manifest.get('topics'), dict):
        raise ValueError('API content manifest is missing its course version or topics.')
    catalog = json.loads((ROOT / 'content/catalog.json').read_text())
    expected_topics, expected_quizzes = set(), {}
    for domain in catalog['domains']:
        for objective in domain['objectives']:
            for topic in objective['topics']:
                if topic.get('lessonPath'):
                    expected_topics.add(topic['id'])
                    lesson = json.loads(source_file(topic['lessonPath']).read_text())
                    expected_quizzes['lesson:' + topic['id']] = lesson['quiz']['questions']
            if objective.get('quizPath'):
                quiz = json.loads(source_file(objective['quizPath']).read_text())
                expected_quizzes['module:' + objective['id']] = quiz['questions']
    quizzes = manifest.get('quizzes', {})
    if set(manifest['topics']) != expected_topics or set(quizzes) != set(expected_quizzes):
        raise ValueError('API manifest does not match the available catalog topics and quizzes.')
    count = 0
    for quiz_id, expected in expected_quizzes.items():
        questions = quizzes[quiz_id].get('questions')
        count += validate_questions(questions, quiz_id, 1)
        if questions != expected:
            raise ValueError(f'API answer manifest differs from the canonical lesson quiz: {quiz_id}')
    return {'topics': len(expected_topics), 'quizzes': len(expected_quizzes), 'questions': count,
            'courseVersion': manifest['courseVersion']}


def validate_api_bundle(output):
    check_owned_output(output, API_OWNER, API_OWNER_FILE)
    for relative in ['host.json', 'package.json', 'package-lock.json', 'content-manifest.json', *REQUIRED_RUNTIME]:
        if not (output / relative).is_file():
            raise ValueError(f'API bundle is missing {relative}.')
    runtime = runtime_sources()
    packaged_runtime = {path.relative_to(output).as_posix() for path in (output / 'src').rglob('*') if path.is_file()}
    if packaged_runtime != set(runtime):
        raise ValueError('API bundle runtime file set differs from the current source.')
    for relative in ['host.json', 'package.json', 'package-lock.json', 'content-manifest.json', *runtime]:
        if sha256(output / relative) != sha256(source_file('api/' + relative)):
            raise ValueError(f'API bundle differs from the current source: {relative}')
    package = json.loads((output / 'package.json').read_text())
    if package.get('dependencies') != DEPENDENCIES or package.get('main') != 'src/functions.cjs':
        raise ValueError('API runtime package or dependency versions do not match the approved build.')
    for name, version in DEPENDENCIES.items():
        installed = output / 'node_modules' / name / 'package.json'
        if not installed.is_file() or json.loads(installed.read_text()).get('version') != version:
            raise ValueError(f'API production dependency is missing or has the wrong version: {name}')
    for relative in ['tests', 'scripts', 'local.settings.json', '.env', '.git']:
        if (output / relative).exists():
            raise ValueError(f'API bundle includes a prohibited source/configuration path: {relative}')
    return validate_manifest(output / 'content-manifest.json')


def build_api(output='api-dist'):
    destination = output_path(output)
    check_owned_output(destination, API_OWNER, API_OWNER_FILE)
    validate()
    generator = source_file('api/scripts/build_manifest.cjs')
    subprocess.run(['node', str(generator)], cwd=ROOT, check=True)
    manifest_summary = validate_manifest(ROOT / 'api/content-manifest.json')
    package = json.loads(source_file('api/package.json').read_text())
    lock = json.loads(source_file('api/package-lock.json').read_text())
    if package.get('dependencies') != DEPENDENCIES or package.get('main') != 'src/functions.cjs':
        raise ValueError('API package must use the exact approved dependencies and runtime entrypoint.')
    if lock.get('packages', {}).get('', {}).get('dependencies') != DEPENDENCIES:
        raise ValueError('API package lock does not match the approved runtime dependencies.')
    runtime = runtime_sources()
    destination.parent.mkdir(parents=True, exist_ok=True)
    stage = Path(tempfile.mkdtemp(prefix='.iaisc2-api-', dir=destination.parent))
    try:
        for relative in ['host.json', 'package.json', 'package-lock.json', 'content-manifest.json', *runtime]:
            target = stage / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source_file('api/' + relative), target)
        subprocess.run(['npm', 'ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund',
                        '--cache', '/tmp/iaisc2-npm-cache'], cwd=stage, check=True)
        # npm creates executable shims; this HTTP Functions package needs no CLI.
        shims = stage / 'node_modules/.bin'
        if shims.is_dir() and not shims.is_symlink():
            shutil.rmtree(shims)
        for relative in runtime:
            subprocess.run(['node', '--check', str(stage / relative)], check=True, capture_output=True)
        metadata = publish_bundle(stage, destination, API_OWNER, API_OWNER_FILE)
        validate_api_bundle(destination)
        return {'output': str(destination), 'files': len(metadata['files']), 'runtime': 'node:22',
                'credentialsIncluded': False, **manifest_summary}
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default='api-dist', help='Dedicated output directory below the repository root.')
    args = parser.parse_args()
    try:
        print(json.dumps(build_api(args.output), indent=2))
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'API build failed: {error}\n')


if __name__ == '__main__':
    main()
