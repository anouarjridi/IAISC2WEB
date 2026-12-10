#!/usr/bin/env python3
"""Offline production-bundle checks; does not establish live Azure authorization."""
import json
from copy import deepcopy
import os
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from build_production import (ROOT, OWNER_FILE, ANSWER_FIELDS, build, collect_sources,
                              public_questions, sha256, validate_public_bundle)
from build_api import API_OWNER_FILE, build_api, validate_api_bundle, validate_manifest, write_api_zip
from deploy_azure import (ARM_API_VERSION, backend_upload_settings, function_resource_id,
                          read_function_settings, validate_backend_mode, validate_linked_backend)

TENANT = '11111111-2222-4333-8444-555555555555'


class LinkedBackendTests(unittest.TestCase):
    def setUp(self):
        self.subscription = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
        self.function_id = (f'/subscriptions/{self.subscription}/resourceGroups/course-rg/'
                            'providers/Microsoft.Web/sites/course-api')
        self.site = {'defaultHostname': 'course-example.azurestaticapps.net'}
        self.function = {'id': self.function_id, 'httpsOnly': True, 'publicNetworkAccess': 'Enabled'}
        self.links = [{'backendResourceId': self.function_id, 'provisioningState': 'Succeeded', 'routingPath': None}]
        self.auth = {'properties': {
            'platform': {'enabled': True, 'runtimeVersion': '~1'},
            'globalValidation': {'requireAuthentication': True, 'unauthenticatedClientAction': 'Return401', 'excludedPaths': []},
            'identityProviders': {'azureStaticWebApps': {'enabled': True,
                'registration': {'clientId': self.site['defaultHostname']}}},
            'httpSettings': {'requireHttps': True},
        }}

    def validate(self, auth=None, links=None, function=None):
        validate_linked_backend(self.site, self.function if function is None else function,
                                self.links if links is None else links,
                                self.auth if auth is None else auth, self.function_id)

    def test_exact_enforced_link_accepts_auth_v2_schema_with_runtime_tilde_one(self):
        self.validate()
        auth = deepcopy(self.auth)
        auth['properties']['globalValidation']['unauthenticatedClientAction'] = 'Return403'
        self.validate(auth=auth)

    def test_arm_registration_collection_with_nested_properties(self):
        registrations = {'value': [{
            'id': '/subscriptions/example/resourceGroups/course-rg/providers/Microsoft.Web/staticSites/course/linkedBackends/course-api',
            'name': 'course-api',
            'type': 'Microsoft.Web/staticSites/linkedBackends',
            'properties': {'backendResourceId': self.function_id, 'region': 'East US 2',
                           'provisioningState': 'Succeeded', 'routingPath': None},
        }]}
        self.validate(links=registrations)
        registrations['value'].append(deepcopy(registrations['value'][0]))
        with self.assertRaisesRegex(ValueError, 'exactly one'):
            self.validate(links=registrations)

    def test_linked_upload_has_no_managed_api_or_runtime(self):
        targets = backend_upload_settings('linked', Path('/unused/api-dist'))
        self.assertEqual(targets, {'API_LOCATION': ''})
        managed = backend_upload_settings('managed', Path('/expected/api-dist'))
        self.assertEqual(managed, {'API_LOCATION': '/expected/api-dist', 'FUNCTION_LANGUAGE': 'node',
                                  'FUNCTION_LANGUAGE_VERSION': '22'})

    def test_existing_linked_backend_rejects_managed_upload(self):
        for site in [{'linkedBackends': self.links}, {'properties': {'linkedBackends': self.links}}]:
            with self.subTest(site=site), self.assertRaisesRegex(ValueError, 'already has a linked backend'):
                validate_backend_mode(site, 'managed')
            validate_backend_mode(site, 'linked')
        for site in [{}, {'linkedBackends': None}, {'linkedBackends': []}]:
            validate_backend_mode(site, 'managed')

    def test_function_settings_use_arm_post_list_and_properties_shape(self):
        properties = {'COURSE_SITE_ID': '/example/staticSite', 'COURSE_TENANT_ID': TENANT}
        with patch('deploy_azure.az_json', return_value={'properties': properties}) as command:
            self.assertEqual(read_function_settings('test-az', self.function_id), properties)
            command.assert_called_once_with('test-az', ['rest', '--method', 'POST', '--url',
                f'https://management.azure.com{self.function_id}/config/appsettings/list?api-version={ARM_API_VERSION}'])
        for response in [[], {}, {'properties': []}]:
            with self.subTest(response=response), patch('deploy_azure.az_json', return_value=response):
                with self.assertRaisesRegex(ValueError, 'ARM properties object'):
                    read_function_settings('test-az', self.function_id)

    def test_function_resource_must_belong_to_selected_subscription_and_not_be_slot(self):
        self.assertEqual(function_resource_id(self.function_id, self.subscription), self.function_id)
        for value in [None, self.function_id + '/slots/staging', self.function_id.replace(self.subscription, TENANT)]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                function_resource_id(value, self.subscription)

    def test_missing_multiple_or_different_backend_link_rejected(self):
        for links in [[], self.links * 2, [{'backendResourceId': self.function_id + '-other', 'provisioningState': 'Succeeded'}]]:
            with self.subTest(links=links), self.assertRaises(ValueError):
                self.validate(links=links)
        function = deepcopy(self.function)
        function['id'] += '-other'
        with self.assertRaises(ValueError):
            self.validate(function=function)

    def test_incomplete_or_wrong_path_backend_link_rejected(self):
        for state in [None, 'Creating', 'Failed']:
            links = deepcopy(self.links)
            links[0]['provisioningState'] = state
            with self.subTest(state=state), self.assertRaises(ValueError):
                self.validate(links=links)
        links = deepcopy(self.links)
        links[0]['routingPath'] = '/different-api'
        with self.assertRaises(ValueError):
            self.validate(links=links)

    def test_disabled_auth_bypasses_and_wrong_swa_binding_rejected(self):
        variants = [
            (('platform', 'enabled'), False),
            (('globalValidation', 'requireAuthentication'), False),
            (('globalValidation', 'unauthenticatedClientAction'), 'AllowAnonymous'),
            (('globalValidation', 'unauthenticatedClientAction'), 'RedirectToLoginPage'),
            (('globalValidation', 'excludedPaths'), ['/api/*']),
            (('httpSettings', 'requireHttps'), False),
            (('identityProviders', 'azureStaticWebApps', 'enabled'), False),
            (('identityProviders', 'azureStaticWebApps', 'registration', 'clientId'), 'another.azurestaticapps.net'),
        ]
        for path, value in variants:
            auth = deepcopy(self.auth)
            target = auth['properties']
            for name in path[:-1]:
                target = target[name]
            target[path[-1]] = value
            with self.subTest(path=path, value=value), self.assertRaises(ValueError):
                self.validate(auth=auth)

    def test_extra_authentication_providers_rejected(self):
        for name, value in [('azureActiveDirectory', {'enabled': True}),
                            ('gitHub', {'registration': {'clientId': 'other'}}),
                            ('customOpenIdConnectProviders', {'other': {'enabled': True}})]:
            auth = deepcopy(self.auth)
            auth['properties']['identityProviders'][name] = value
            with self.subTest(provider=name), self.assertRaises(ValueError):
                self.validate(auth=auth)
        auth = deepcopy(self.auth)
        auth['properties']['identityProviders']['azureActiveDirectory'] = {'enabled': False}
        self.validate(auth=auth)

    def test_insecure_or_unreachable_backend_rejected(self):
        for key, value in [('httpsOnly', False), ('publicNetworkAccess', 'Disabled')]:
            function = deepcopy(self.function)
            function[key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.validate(function=function)


class ProductionBuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        (ROOT / 'test-results').mkdir(exist_ok=True)
        cls.work = tempfile.TemporaryDirectory(prefix='production-build-', dir=ROOT / 'test-results')
        cls.directory = Path(cls.work.name)
        cls.sources = collect_sources()
        cls.before = {path: sha256(ROOT / path) for path in cls.sources}
        cls.api_output = cls.directory / 'api-bundle'
        cls.api_source_modes = {path: stat.S_IMODE(path.stat().st_mode)
                                for path in (ROOT / 'api').rglob('*')
                                if path.is_file() and 'node_modules' not in path.parts}
        previous_umask = os.umask(0o077)
        try:
            cls.api_result = build_api(cls.api_output)
        finally:
            os.umask(previous_umask)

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

    def test_api_permissions_are_portable_under_restrictive_umask(self):
        for path in [self.api_output, *self.api_output.rglob('*')]:
            expected = 0o755 if path.is_dir() else 0o644
            self.assertEqual(stat.S_IMODE(path.stat().st_mode), expected, str(path))
        self.assertEqual({path: stat.S_IMODE(path.stat().st_mode) for path in self.api_source_modes},
                         self.api_source_modes, 'Building must not change source or configuration permissions.')

    def test_api_manifest_rejects_stale_reading_and_assessment_versions(self):
        canonical = json.loads((self.api_output / 'content-manifest.json').read_text())
        topic_id = next(iter(canonical['topics']))
        quiz_id = 'lesson:' + topic_id
        destination = self.directory / 'version-mismatch.json'
        for field in ['course', 'reading', 'quiz', 'boolean-reading', 'float-quiz']:
            changed = deepcopy(canonical)
            if field == 'course':
                changed['courseVersion'] += '-stale'
            elif field == 'reading':
                changed['topics'][topic_id]['version'] += 1
            elif field == 'boolean-reading':
                changed['topics'][topic_id]['version'] = True
            elif field == 'float-quiz':
                changed['quizzes'][quiz_id]['version'] = float(changed['quizzes'][quiz_id]['version'])
            else:
                changed['quizzes'][quiz_id]['version'] += 1
            destination.write_text(json.dumps(changed))
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, 'version differs'):
                validate_manifest(destination)

    def test_api_rejects_unreadable_files_and_untraversable_directories(self):
        for relative, mode, message in [('.', 0o700, 'directory'),
                                        ('src', 0o744, 'directory'),
                                        ('node_modules/@azure/functions', 0o700, 'directory'),
                                        ('src/functions.cjs', 0o600, 'file'),
                                        (API_OWNER_FILE, 0o600, 'file')]:
            path = self.api_output / relative
            original = stat.S_IMODE(path.stat().st_mode)
            try:
                path.chmod(mode)
                with self.subTest(path=relative), self.assertRaisesRegex(ValueError, 'API bundle ' + message):
                    validate_api_bundle(self.api_output)
            finally:
                path.chmod(original)

    def test_api_zip_preserves_explicit_linux_modes_and_root_layout(self):
        archive = self.directory / 'api-portable.zip'
        result = write_api_zip(self.api_output, archive)
        self.assertEqual(result['sha256'], sha256(archive))
        with zipfile.ZipFile(archive) as bundle:
            self.assertIn('host.json', bundle.namelist())
            self.assertIn('src/', bundle.namelist())
            expected_paths = {path.relative_to(self.api_output).as_posix() + ('/' if path.is_dir() else '')
                              for path in self.api_output.rglob('*')}
            self.assertEqual(set(bundle.namelist()), expected_paths)
            for entry in bundle.infolist():
                self.assertEqual(entry.create_system, 3)
                expected_mode = (stat.S_IFDIR | 0o755) if entry.is_dir() else (stat.S_IFREG | 0o644)
                self.assertEqual(entry.external_attr >> 16, expected_mode, entry.filename)
            self.assertEqual(bundle.read('src/functions.cjs'), (self.api_output / 'src/functions.cjs').read_bytes())
        before = archive.read_bytes()
        with self.assertRaises(FileExistsError):
            write_api_zip(self.api_output, archive)
        self.assertEqual(archive.read_bytes(), before)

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
