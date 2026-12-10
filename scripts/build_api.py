#!/usr/bin/env python3
"""Package the Node 22 Functions API and its server-only course manifest."""
import argparse
import json
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile
import zipfile

from build_production import ROOT, check_owned_output, output_path, publish_bundle, sha256, source_file
from validate_course import validate, validate_questions

API_OWNER_FILE = '.iaisc2-api-build.json'
API_OWNER = 'iaisc2web-api-builder-v1'
DEPENDENCIES = {'@azure/functions': '4.17.1', '@azure/cosmos': '4.10.3'}
REQUIRED_RUNTIME = ['src/functions.cjs', 'src/http.cjs', 'src/service.cjs', 'src/repository.cjs', 'src/errors.cjs']


def normalize_bundle_permissions(output):
    """Make only generated runtime files readable by Azure's distinct worker UID."""
    for path in [output, *output.rglob('*')]:
        if path.is_symlink():
            raise ValueError('API bundles must not contain symbolic links.')
        if path.is_dir():
            path.chmod(0o755)
        elif path.is_file():
            path.chmod(0o644)
        else:
            raise ValueError('API bundles must contain only regular files and directories.')


def validate_bundle_permissions(output):
    for path in [output, *output.rglob('*')]:
        if path.is_symlink():
            raise ValueError('API bundles must not contain symbolic links.')
        mode = stat.S_IMODE(path.stat().st_mode)
        relative = '.' if path == output else path.relative_to(output).as_posix()
        if path.is_dir():
            if mode & 0o005 != 0o005:
                raise ValueError(f'API bundle directory is not world-readable and traversable: {relative}')
        elif path.is_file():
            if not mode & 0o004:
                raise ValueError(f'API bundle file is not world-readable: {relative}')
        else:
            raise ValueError('API bundles must contain only regular files and directories.')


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
    if manifest['courseVersion'] != catalog['courseVersion']:
        raise ValueError('API manifest course version differs from the catalog.')
    expected_topics, expected_quizzes, expected_quiz_versions = {}, {}, {}
    for domain in catalog['domains']:
        for objective in domain['objectives']:
            for topic in objective['topics']:
                if topic.get('lessonPath'):
                    expected_topics[topic['id']] = topic['contentVersion']
                    lesson = json.loads(source_file(topic['lessonPath']).read_text())
                    expected_quizzes['lesson:' + topic['id']] = lesson['quiz']['questions']
                    quiz_version = lesson['quiz'].get('version')
                    expected_quiz_versions['lesson:' + topic['id']] = lesson['version'] if quiz_version is None else quiz_version
            if objective.get('quizPath'):
                quiz = json.loads(source_file(objective['quizPath']).read_text())
                expected_quizzes['module:' + objective['id']] = quiz['questions']
                expected_quiz_versions['module:' + objective['id']] = quiz['version']
    quizzes = manifest.get('quizzes', {})
    if set(manifest['topics']) != set(expected_topics) or set(quizzes) != set(expected_quizzes):
        raise ValueError('API manifest does not match the available catalog topics and quizzes.')
    for topic_id, version in expected_topics.items():
        actual_version = manifest['topics'][topic_id].get('version')
        if type(actual_version) is not int or actual_version != version:
            raise ValueError(f'API manifest lesson version differs from the catalog: {topic_id}')
    count = 0
    for quiz_id, expected in expected_quizzes.items():
        actual_version = quizzes[quiz_id].get('version')
        if type(actual_version) is not int or actual_version != expected_quiz_versions[quiz_id]:
            raise ValueError(f'API manifest quiz version differs from the canonical assessment: {quiz_id}')
        questions = quizzes[quiz_id].get('questions')
        count += validate_questions(questions, quiz_id, 1)
        if questions != expected:
            raise ValueError(f'API answer manifest differs from the canonical lesson quiz: {quiz_id}')
    return {'topics': len(expected_topics), 'quizzes': len(expected_quizzes), 'questions': count,
            'courseVersion': manifest['courseVersion']}


def validate_api_bundle(output):
    validate_bundle_permissions(output)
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
        normalize_bundle_permissions(stage)
        metadata = publish_bundle(stage, destination, API_OWNER, API_OWNER_FILE)
        # publish_bundle writes its ownership record after the stage is complete;
        # its creation mode also needs to be independent of the caller's umask.
        (destination / API_OWNER_FILE).chmod(0o644)
        validate_api_bundle(destination)
        return {'output': str(destination), 'files': len(metadata['files']), 'runtime': 'node:22',
                'credentialsIncluded': False, 'directoryMode': '0755', 'fileMode': '0644', **manifest_summary}
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def write_api_zip(output, archive):
    """Create a new root-content ZIP with explicit Linux worker permissions."""
    validate_api_bundle(output)
    archive = Path(archive).absolute()
    if archive.resolve().is_relative_to(output.resolve()):
        raise ValueError('The API ZIP must be outside the API bundle directory.')
    # Exclusive creation preserves any existing user file, including symlinks.
    with archive.open('xb') as destination:
        try:
            with zipfile.ZipFile(destination, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
                for path in sorted(output.rglob('*')):
                    relative = path.relative_to(output).as_posix()
                    is_directory = path.is_dir()
                    info = zipfile.ZipInfo(relative + '/' if is_directory else relative)
                    info.create_system = 3  # Unix file type/mode in external_attr.
                    info.external_attr = ((stat.S_IFDIR | 0o755) if is_directory else (stat.S_IFREG | 0o644)) << 16
                    if is_directory:
                        info.external_attr |= 0x10
                    info.compress_type = zipfile.ZIP_DEFLATED
                    bundle.writestr(info, b'' if is_directory else path.read_bytes())
        except Exception:
            archive.unlink()
            raise
    return {'path': str(archive), 'sha256': sha256(archive)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', default='api-dist', help='Dedicated output directory below the repository root.')
    parser.add_argument('--zip', dest='archive', help='Also create a new ZIP at this path, with explicit Linux permissions; never overwrite.')
    args = parser.parse_args()
    try:
        result = build_api(args.output)
        if args.archive:
            result['zip'] = write_api_zip(Path(result['output']), args.archive)
        print(json.dumps(result, indent=2))
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        parser.exit(1, f'API build failed: {error}\n')


if __name__ == '__main__':
    main()
