#!/usr/bin/env python3
"""Offline production-bundle checks; does not establish live Azure authorization."""
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from build_production import ROOT, OWNER_FILE, build, collect_sources, sha256

TENANT = '11111111-2222-4333-8444-555555555555'


class ProductionBuildTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        (ROOT / 'test-results').mkdir(exist_ok=True)
        cls.work = tempfile.TemporaryDirectory(prefix='production-build-', dir=ROOT / 'test-results')
        cls.directory = Path(cls.work.name)
        cls.sources = collect_sources()
        cls.before = {path: sha256(ROOT / path) for path in cls.sources}

    @classmethod
    def tearDownClass(cls):
        cls.work.cleanup()

    def test_bundle_references_and_private_routes(self):
        output = self.directory / 'bundle'
        result = build(TENANT, output)
        self.assertFalse(result['progressPersistence'])
        config = json.loads((output / 'staticwebapp.config.json').read_text())
        registration = config['auth']['identityProviders']['azureActiveDirectory']['registration']
        self.assertEqual(registration['openIdIssuer'], f'https://login.microsoftonline.com/{TENANT}/v2.0')
        self.assertEqual(registration['clientSecretSettingName'], 'OVERRIDE_USE_MI_FIC_ASSERTION_CLIENTID')
        self.assertEqual(set(config['auth']['identityProviders']), {'azureActiveDirectory'})
        self.assertEqual(config['routes'][-1], {'route': '/*', 'allowedRoles': ['authenticated']})
        self.assertNotIn('navigationFallback', config)
        self.assertEqual(config['responseOverrides']['401']['redirect'], '/.auth/login/aad')
        for route in config['routes']:
            self.assertTrue(route.get('statusCode') == 404 or route.get('allowedRoles') == ['authenticated'])
        expected = set(self.sources) | {'staticwebapp.config.json', 'index.html', OWNER_FILE}
        actual = {p.relative_to(output).as_posix() for p in output.rglob('*') if p.is_file()}
        self.assertEqual(actual, expected)
        self.assertFalse(any(Path(p).parts[0] in {'.git', 'scripts', 'docs', 'node_modules', 'deploy'} for p in actual))
        self.assertTrue(all(not p.endswith(('.pdf', '.env', '.tex')) for p in actual))
        for relative in self.sources:
            if relative not in {'prototype/index.html', 'prototype/app.js'}:
                self.assertEqual(sha256(output / relative), self.before[relative])
        html = (output / 'prototype/index.html').read_text()
        javascript = (output / 'prototype/app.js').read_text()
        self.assertIn('Microsoft Entra organization access', html)
        self.assertIn('progress is not saved', html)
        self.assertNotIn('sign-in and cloud progress are not connected', html)
        self.assertNotIn('no signed-in learner', javascript)
        self.assertIn('Practice scores clear when you reload the page.', javascript)
        subprocess.run(['node', '--check', str(output / 'prototype/app.js')], check=True, capture_output=True)
        build(TENANT, output)
        self.assertEqual({path: sha256(ROOT / path) for path in self.sources}, self.before)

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
        for output in [ROOT, ROOT / 'content', ROOT / 'prototype/build', ROOT / 'scripts/output', ROOT / '.git/build', ROOT.parent / 'unsafe-build']:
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
