"""Installation tests use temporary agent directories, never the user's skills."""
import importlib.util
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('skill_install', Path(__file__).resolve().parents[1] / 'install.py')
installer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(installer)


class InstallTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.repo = self.root / 'checkout'
        for name in installer.SKILLS:
            folder = self.repo / 'skills' / name
            folder.mkdir(parents=True)
            (folder / 'SKILL.md').write_text('---\nname: ' + name + '\n---\n')
        self.destination = self.root / 'agent/skills'
        patcher = patch.object(installer, 'REPO_ROOT', self.repo)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_install_and_repeat_preserve_source_and_are_idempotent(self):
        records = installer.install(self.destination, installer.SKILLS)
        self.assertTrue(all(record['status'] == 'installed' for record in records))
        for name in installer.SKILLS:
            self.assertEqual((self.destination / name).resolve(), self.repo / 'skills' / name)
        records = installer.install(self.destination, installer.SKILLS)
        self.assertTrue(all(record['status'] == 'already_installed' for record in records))

    def test_conflicting_skill_preserves_existing_config_and_registers_nothing(self):
        existing = self.destination / 'wechat-draft'
        existing.mkdir(parents=True)
        private = existing / 'account.json'
        private.write_text('private test sentinel')
        with self.assertRaises(FileExistsError):
            installer.install(self.destination, installer.SKILLS)
        self.assertFalse((self.destination / 'wechat-render').exists())
        self.assertEqual(private.read_text(), 'private test sentinel')

    def test_broken_existing_link_is_preserved(self):
        self.destination.mkdir(parents=True)
        existing = self.destination / 'wechat-draft'
        existing.symlink_to(self.root / 'old-source')
        with self.assertRaises(FileExistsError):
            installer.install(self.destination, installer.SKILLS)
        self.assertTrue(existing.is_symlink())
        self.assertFalse((self.destination / 'wechat-render').exists())

    def test_install_only_render(self):
        installer.install(self.destination, ['wechat-render'])
        self.assertTrue((self.destination / 'wechat-render').is_symlink())
        self.assertFalse((self.destination / 'wechat-draft').exists())

    def test_same_checkout_legacy_links_migrate_to_skills_folder(self):
        self.destination.mkdir(parents=True)
        for name in installer.SKILLS:
            (self.destination / name).symlink_to(self.repo / name, target_is_directory=True)
        records = installer.install(self.destination, installer.SKILLS)
        self.assertTrue(all(record['status'] == 'migrated' for record in records))
        for name in installer.SKILLS:
            self.assertEqual((self.destination / name).resolve(), self.repo / 'skills' / name)

    def test_failed_migration_restores_original_link(self):
        self.destination.mkdir(parents=True)
        old = self.repo / 'wechat-render'
        (self.destination / 'wechat-render').symlink_to(old, target_is_directory=True)
        original = Path.symlink_to

        def fail_new_skill(target, source, **kwargs):
            if target.name == 'wechat-draft':
                raise OSError('simulated failure after migration')
            return original(target, source, **kwargs)

        with patch.object(Path, 'symlink_to', fail_new_skill):
            with self.assertRaises(OSError):
                installer.install(self.destination, installer.SKILLS)
        self.assertEqual((self.destination / 'wechat-render').resolve(), old)
        self.assertFalse((self.destination / 'wechat-draft').exists())

    def test_partial_creation_rolls_back_only_new_links(self):
        original = Path.symlink_to

        def fail_second(target, source, **kwargs):
            if target.name == 'wechat-draft':
                raise OSError('simulated filesystem failure')
            return original(target, source, **kwargs)

        with patch.object(Path, 'symlink_to', fail_second):
            with self.assertRaises(OSError):
                installer.install(self.destination, installer.SKILLS)
        self.assertEqual(list(self.destination.iterdir()), [])
        self.assertTrue((self.repo / 'skills/wechat-render/SKILL.md').is_file())


if __name__ == '__main__':
    unittest.main()
