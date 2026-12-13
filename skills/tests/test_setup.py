"""Runtime checksum, reuse and dependency refresh checks; no real downloads."""
import hashlib
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch

SKILLS_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SKILLS_DIR))
spec = importlib.util.spec_from_file_location('wechat_setup', SKILLS_DIR / 'setup.py')
setup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(setup)


class SetupTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.runtime = self.root / '.wechat-tools'
        self.render = self.root / 'skills/wechat-render'
        self.render.mkdir(parents=True)
        (self.render / 'package.json').write_text('{}')
        (self.render / 'package-lock.json').write_text('{}')
        self.node = self.root / 'node/bin/node'
        self.node.parent.mkdir(parents=True)
        self.node.write_text('fake node')
        self.node.chmod(0o755)
        self.npm = self.node.with_name('npm')
        self.npm.write_text('fake npm')
        self.browser = self.root / 'chromium'
        self.browser.write_text('fake browser')
        for key,value in [('ROOT',self.root),('RUNTIME',self.runtime),('RENDER',self.render)]:
            patcher=patch.object(setup,key,value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def test_node_download_requires_matching_sha256_and_filename(self):
        archive=self.root/'node-test.tar.gz'
        archive.write_bytes(b'local archive fixture')
        digest=hashlib.sha256(archive.read_bytes()).hexdigest()
        setup.verify_archive(archive, digest+'  '+archive.name+'\n')
        archive.write_bytes(b'changed contents')
        with self.assertRaisesRegex(ValueError,'校验失败'):
            setup.verify_archive(archive,digest+'  '+archive.name+'\n')
        with self.assertRaisesRegex(ValueError,'校验失败'):
            setup.verify_archive(archive,digest+'  another-file.tar.gz\n')

    def test_runtime_reuses_dependencies_and_refreshes_after_lock_changes(self):
        installs=[]
        def run(command,**kwargs):
            if 'ci' in command:
                installs.append(command)
                for relative in ('node_modules/playwright/cli.js','node_modules/sharp/package.json'):
                    file=self.render/relative
                    file.parent.mkdir(parents=True,exist_ok=True)
                    file.write_text('{}')
            if '-p' in command:
                return SimpleNamespace(stdout=str(self.browser))
        with patch.object(setup,'ensure_node',return_value=(self.node,self.npm)), patch.object(setup,'run',side_effect=run):
            first=setup.prepare_environment()
            second=setup.prepare_environment()
            self.assertEqual(first['PATH'],second['PATH'])
            self.assertEqual(len(installs),1)
            (self.render/'package-lock.json').write_text('{"updated":true}')
            setup.prepare_environment()
            self.assertEqual(len(installs),2)
            (self.runtime/'bin/python3').unlink()
            setup.prepare_environment()
            self.assertTrue((self.runtime/'bin/python3').is_file())

    def test_failed_browser_launch_does_not_mark_install_ready(self):
        import subprocess
        def run(command,**kwargs):
            if '-e' in command:
                raise subprocess.CalledProcessError(1,command)
        with patch.object(setup,'ensure_node',return_value=(self.node,self.npm)),patch.object(setup,'run',side_effect=run):
            with self.assertRaises(subprocess.CalledProcessError):
                setup.prepare_environment()
        self.assertFalse((self.runtime/'ready.json').exists())

    def test_supported_platform_archives_are_specific_and_unknown_platforms_stop(self):
        self.assertIn('darwin-arm64',setup.archive_name('Darwin','arm64'))
        self.assertIn('linux-x64',setup.archive_name('Linux','x86_64'))
        with self.assertRaises(ValueError):setup.archive_name('Windows','AMD64')
        with self.assertRaises(ValueError):setup.archive_name('Linux','unsupported')


if __name__=='__main__':unittest.main()
