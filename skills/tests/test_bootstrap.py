"""Exercise the real Bash entry with isolated, offline download fixtures."""
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest

SOURCE = Path(__file__).resolve().parents[1] / 'install.sh'


class BootstrapTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.project = self.root / 'local project'
        (self.project / 'skills').mkdir(parents=True)
        self.script = self.project / 'skills/install.sh'
        self.script.write_text(SOURCE.read_text())
        (self.project / 'skills/setup.py').write_text(
            'import json,sys\nprint(json.dumps({"args":sys.argv[1:],"python":sys.executable}))\n')
        self.bin = self.root / 'bin'
        self.bin.mkdir()
        for name in ('uname','dirname','mkdir','tar','mktemp','mv','rm','sh','cp','chmod'):
            (self.bin / name).symlink_to(shutil.which(name))
        (self.bin / 'python3').symlink_to(sys.executable)
        archive = self.root / 'source.tar.gz'
        with tarfile.open(archive, 'w:gz') as bundle:
            bundle.add(self.project, arcname='project-main')
        uv = self.root / 'fake-uv'
        uv.write_text('#!' + sys.executable + '\nimport sys\n'
                      'if sys.argv[1:3]==["python","find"]: print(sys.executable)\n')
        uv.chmod(0o755)
        installer = ('#!/bin/sh\n[ "$UV_NO_MODIFY_PATH" = 1 ] || exit 9\n'
                     'mkdir -p "$UV_INSTALL_DIR"\n'
                     f'cp "{uv}" "$UV_INSTALL_DIR/uv"\n')
        curl = self.bin / 'curl'
        curl.write_text('#!' + sys.executable + '\nimport sys,shutil\nfrom pathlib import Path\n'
                        'args=sys.argv[1:]\nout=Path(args[args.index("--output")+1])\n'
                        'url=next(arg for arg in args if arg.startswith("https://"))\n'
                        f'if url.startswith("https://codeload.github.com/"): shutil.copyfile({str(archive)!r},out)\n'
                        f'elif url=="https://astral.sh/uv/install.sh": out.write_text({installer!r})\n'
                        'else: raise RuntimeError("Unexpected download")\n')
        curl.chmod(0o755)
        self.env = {**os.environ, 'PATH': str(self.bin)}

    def invoke(self, *args, stdin=False):
        command = ['/bin/bash', '-s', '--'] if stdin else ['/bin/bash', str(self.script)]
        return subprocess.run([*command, *args], input=SOURCE.read_text() if stdin else None,
                              env=self.env, text=True, capture_output=True, timeout=20)

    def test_zero_arguments_work_on_macos_bash_and_paths_with_spaces(self):
        result = self.invoke()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout.splitlines()[-1])['args'], [])
        self.assertEqual((self.project / '.wechat-tools/.gitignore').read_text().splitlines()[-1], '*')

    def test_missing_python_is_prepared_without_changing_user_path(self):
        (self.bin / 'python3').unlink()
        result = self.invoke('--no-open', '--dest', str(self.root / 'agent skills'))
        self.assertEqual(result.returncode, 0, result.stderr)
        args = json.loads(result.stdout.splitlines()[-1])['args']
        self.assertEqual(args, ['--no-open','--dest',str(self.root / 'agent skills')])
        self.assertTrue((self.project / '.wechat-tools/uv/uv').exists())
        self.assertFalse((self.bin / 'python3').exists())

    def test_piped_entry_downloads_a_complete_checkout_and_preserves_options(self):
        target = self.root / 'downloaded project'
        result = self.invoke('--dir', str(target), '--ref', 'feature/test', '--no-open', stdin=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((target / 'skills/install.sh').is_file())
        self.assertEqual(json.loads(result.stdout.splitlines()[-1])['args'], ['--no-open'])
        self.assertEqual(list(self.root.glob('.wechat-install.*')), [])

    def test_existing_unrelated_directory_is_left_untouched(self):
        target = self.root / 'notes'
        target.mkdir()
        (target / 'keep.txt').write_text('private notes')
        result = self.invoke('--dir', str(target), stdin=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual((target / 'keep.txt').read_text(), 'private notes')
        self.assertEqual([p.name for p in target.iterdir()], ['keep.txt'])

    def test_rerun_reuses_checkout_instead_of_overwriting_edits(self):
        target = self.root / 'downloaded'
        first = self.invoke('--dir', str(target), '--no-open', stdin=True)
        self.assertEqual(first.returncode, 0, first.stderr)
        marker = target / 'my-edit.md'
        marker.write_text('keep my changes')
        second = self.invoke('--dir', str(target), '--no-open', stdin=True)
        self.assertEqual(second.returncode, 0, second.stderr)
        self.assertEqual(marker.read_text(), 'keep my changes')


if __name__ == '__main__':
    unittest.main()
