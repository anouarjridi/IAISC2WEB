#!/usr/bin/env python3
"""Offline production-bundle checks; does not establish live Azure authorization."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from build_production import (ROOT, OWNER_FILE, ANSWER_FIELDS, build, collect_sources,
                              public_questions, sha256, validate_public_bundle)
from build_api import API_OWNER_FILE, build_api, validate_api_bundle

TENANT = '11111111-2222-4333-8444-555555555555'


class ProductionBuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        (ROOT / 'test-results').mkdir(exist_ok=True)
        cls.work = tempfile.TemporaryDirectory(prefix='production-build-', dir=ROOT / 'test-results')
        cls.directory = Path(cls.work.name)
        cls.sources = collect_sources()
        cls.before = {path: sha256(ROOT / path) for path in cls.sources}
        cls.api_output = cls.directory / 'api-bundle'
        cls.api_result = build_api(cls.api_output)

    @classmethod
    def tearDownClass(cls):
        cls.work.cleanup()

    def test_bundle_references_and_private_routes(self):
        output = self.directory / 'bundle'
        result = build(TENANT, output)
        self.assertFalse(result['clientAnswerKeys'])
        self.assertEqual(result['apiRuntime'], 'node:22')
        config = json.loads((output / 'staticwebapp.config.json').read_text())
        registration = config['auth']['identityProviders']['azureActiveDirectory']['registration']
        self.assertEqual(registration['openIdIssuer'], f'https://login.microsoftonline.com/{TENANT}/v2.0')
        self.assertEqual(registration['clientSecretSettingName'], 'OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID')
        self.assertEqual(set(config['auth']['identityProviders']), {'azureActiveDirectory'})
        self.assertEqual(config['routes'][-1], {'route': '/*', 'allowedRoles': ['authenticated']})
        self.assertNotIn('navigationFallback', config)
        self.assertEqual(config['responseOverrides']['401']['redirect'], '/.auth/login/aad')
        self.assertEqual(config['platform'], {'apiRuntime': 'node:22'})
        for route in config['routes']:
            self.assertTrue(route.get('statusCode') == 404 or route.get('allowedRoles') == ['authenticated'])
        expected = set(self.sources) | {'staticwebapp.config.json', 'index.html', OWNER_FILE}
        actual = {p.relative_to(output).as_posix() for p in output.rglob('*') if p.is_file()}
        self.assertEqual(actual, expected)
        self.assertFalse(any(Path(p).parts[0] in {'.git', 'scripts', 'docs', 'node_modules', 'deploy', 'api', 'api-dist'} for p in actual))
        self.assertTrue(all(not p.endswith(('.pdf', '.env', '.tex')) for p in actual))
        for relative in self.sources:
            if relative.endswith('.json'):
                actual_data = json.loads((output / relative).read_text())
                original_data = json.loads((ROOT / relative).read_text())
                self.assertEqual(actual_data, public_questions(original_data))
                if relative.startswith('content/lessons/'):
                    authored, public = original_data['quiz']['questions'], actual_data['quiz']['questions']
                    self.assertEqual(actual_data['sections'], original_data['sections'])
                elif relative.startswith('content/quizzes/'):
                    authored, public = original_data['questions'], actual_data['questions']
                else:
                    authored, public = [], []
                self.assertEqual(len(public), len(authored))
                for original_question, public_question in zip(authored, public):
                    self.assertFalse(ANSWER_FIELDS.intersection(public_question))
                    for field in ['id', 'prompt', 'options']:
                        self.assertEqual(public_question[field], original_question[field])
            elif relative != 'prototype/index.html':
                self.assertEqual(sha256(output / relative), self.before[relative])
        html = (output / 'prototype/index.html').read_text()
        self.assertIn('<meta name="course-runtime" content="azure">', html)
        self.assertNotIn('<meta name="course-runtime" content="preview">', html)
        self.assertLess(html.index('src="progress.js"'), html.index('src="app.js"'))
        subprocess.run(['node', '--check', str(output / 'prototype/app.js')], check=True, capture_output=True)
        subprocess.run(['node', '--check', str(output / 'prototype/progress.js')], check=True, capture_output=True)
        self.assertFalse(validate_public_bundle(output)['clientAnswerKeys'])
        build(TENANT, output)
        self.assertEqual({path: sha256(ROOT / path) for path in self.sources}, self.before)

    def test_api_keeps_canonical_keys_and_production_dependencies(self):
        summary = validate_api_bundle(self.api_output)
        self.assertEqual(summary['questions'], self.api_result['questions'])
        self.assertGreater(summary['questions'], 0)
        self.assertTrue((self.api_output / API_OWNER_FILE).is_file())
        manifest = json.loads((self.api_output / 'content-manifest.json').read_text())
        for quiz in manifest['quizzes'].values():
            for question in quiz['questions']:
                self.assertTrue(ANSWER_FIELDS.issubset(question))
                self.assertEqual(len(question['optionExplanations']), len(question['options']))
        for path in ['tests', 'scripts', 'local.settings.json', '.env', '.git']:
            self.assertFalse((self.api_output / path).exists())
        self.assertTrue((self.api_output / 'node_modules/@azure/functions/package.json').is_file())
        self.assertTrue((self.api_output / 'node_modules/@azure/cosmos/package.json').is_file())

    def test_api_rejects_stale_runtime_and_missing_http_handler(self):
        output = self.directory / 'stale-api'
        shutil.copytree(self.api_output, output)
        relative = 'src/http.cjs'
        target = output / relative
        original = target.read_bytes()
        target.write_bytes(original + b'\n// stale runtime artifact\n')
        metadata_path = output / API_OWNER_FILE
        metadata = json.loads(metadata_path.read_text())
        metadata['files'][relative] = sha256(target)
        metadata_path.write_text(json.dumps(metadata))
        with self.assertRaisesRegex(ValueError, 'differs from the current source: src/http.cjs'):
            validate_api_bundle(output)
        target.unlink()
        del metadata['files'][relative]
        metadata_path.write_text(json.dumps(metadata))
        with self.assertRaisesRegex(ValueError, 'missing src/http.cjs'):
            validate_api_bundle(output)

    def test_frontend_rejects_answer_leak_even_with_updated_ownership_record(self):
        output = self.directory / 'leaking-build'
        build(TENANT, output)
        relative = next(name for name in self.sources if name.startswith('content/lessons/'))
        lesson_path = output / relative
        lesson = json.loads(lesson_path.read_text())
        lesson['quiz']['questions'][0]['correctIndex'] = 0
        lesson_path.write_text(json.dumps(lesson))
        metadata_path = output / OWNER_FILE
        metadata = json.loads(metadata_path.read_text())
        metadata['files'][relative] = sha256(lesson_path)
        metadata_path.write_text(json.dumps(metadata))
        with self.assertRaisesRegex(ValueError, 'server-only answer'):
            validate_public_bundle(output)

    def test_frontend_rejects_early_anonymous_route(self):
        output = self.directory / 'anonymous-route'
        build(TENANT, output)
        relative = 'staticwebapp.config.json'
        path = output / relative
        config = json.loads(path.read_text())
        config['routes'].insert(0, {'route': '/content/*', 'allowedRoles': ['anonymous']})
        path.write_text(json.dumps(config))
        metadata_path = output / OWNER_FILE
        metadata = json.loads(metadata_path.read_text())
        metadata['files'][relative] = sha256(path)
        metadata_path.write_text(json.dumps(metadata))
        with self.assertRaisesRegex(ValueError, 'private managed Node 22'):
            validate_public_bundle(output)

    def test_invalid_tenant_never_writes_output(self):
        for tenant in ['', 'common', 'organizations', 'not-a-uuid', '00000000-0000-0000-0000-000000000000']:
            output = self.directory / 'invalid-tenant'
            with self.assertRaises(ValueError):
                build(tenant, output)
            self.assertFalse(output.exists())

    def test_cli_requires_explicit_tenant(self):
        result = subprocess.run(['python3', str(ROOT / 'scripts/build_production.py')], text=True, capture_output=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('--tenant-id', result.stderr)

    def test_protected_and_external_outputs_rejected(self):
        for output in [ROOT, ROOT / 'content', ROOT / 'prototype/build', ROOT / 'scripts/output', ROOT / 'api', ROOT / '.git/build', ROOT.parent / 'unsafe-build']:
            with self.assertRaises(ValueError):
                build(TENANT, output)

    def test_unknown_files_preserved(self):
        output = self.directory / 'user-files'
        output.mkdir()
        (output / 'notes.txt').write_text('Preserve this user file.')
        with self.assertRaises(ValueError):
            build(TENANT, output)
        self.assertEqual((output / 'notes.txt').read_text(), 'Preserve this user file.')

    def test_modified_build_preserved(self):
        output = self.directory / 'modified-build'
        build(TENANT, output)
        target = output / 'prototype/index.html'
        target.write_text('Locally edited output')
        with self.assertRaises(ValueError):
            build(TENANT, output)
        self.assertEqual(target.read_text(), 'Locally edited output')

    def test_symlink_output_rejected(self):
        destination = self.directory / 'symlink-target'
        destination.mkdir()
        output = self.directory / 'symlink-output'
        output.symlink_to(destination, target_is_directory=True)
        with self.assertRaises(ValueError):
            build(TENANT, output)
        self.assertTrue(output.is_symlink())


if __name__ == '__main__':
    unittest.main(verbosity=2)
