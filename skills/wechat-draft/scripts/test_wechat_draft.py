"""Offline checks for draft upload semantics; never calls WeChat."""
import argparse
import base64
import io
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import wechat_draft as draft


PNG = base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=')


def assert_private_outputs_ignored(test, root, output):
    """Exercise a real git add in a temporary repo, including nested artifacts."""
    root, output = root.resolve(), output.resolve()
    git = ['git', '-c', 'core.excludesFile=/dev/null', '-C', str(root)]
    subprocess.run([*git, 'init', '--quiet'], check=True, capture_output=True)
    subprocess.run([*git, 'add', '.'], check=True, capture_output=True)
    staged = subprocess.check_output([*git, 'ls-files', '-z']).decode().split('\0')
    prefix = output.relative_to(root).as_posix() + '/'
    test.assertFalse(any(name.startswith(prefix) for name in staged), staged)
    test.assertIn('article.html', staged)  # Other source files remain trackable.


class InstallationTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name).resolve()
        self.script = self.root / 'checkout/skills/wechat-draft/scripts/wechat_draft.py'
        self.script.parent.mkdir(parents=True)
        self.script.touch()
        for patcher in (patch.object(draft, '__file__', str(self.script)),
                        patch.dict(os.environ, {}, clear=True),
                        patch.object(draft.Path, 'home', return_value=self.root / 'home')):
            patcher.start()
            self.addCleanup(patcher.stop)

    def renderer(self, relative):
        script = self.root / relative
        script.parent.mkdir(parents=True, exist_ok=True)
        script.write_text('// offline renderer fixture')
        return script

    def test_sibling_checkout_precedes_global_skill(self):
        sibling = self.renderer('checkout/skills/wechat-render/scripts/render.mjs')
        self.renderer('home/.codex/skills/wechat-render/scripts/render.mjs')
        self.assertEqual(draft.resolve_renderer(), sibling)

    def test_explicit_and_environment_paths_take_precedence(self):
        self.renderer('checkout/skills/wechat-render/scripts/render.mjs')
        env = self.renderer('custom/env.mjs')
        explicit = self.renderer('custom/explicit.mjs')
        with patch.dict(os.environ, {'WECHAT_RENDER_SCRIPT': str(env)}):
            self.assertEqual(draft.resolve_renderer(), env)
            self.assertEqual(draft.resolve_renderer(str(explicit)), explicit)
            with self.assertRaisesRegex(draft.DraftError, '指定'):
                draft.resolve_renderer(str(self.root / 'missing.mjs'))

    def test_codex_home_fallback_and_missing_renderer(self):
        with self.assertRaisesRegex(draft.DraftError, '未找到'):
            draft.resolve_renderer()
        fallback = self.renderer('custom-codex/skills/wechat-render/scripts/render.mjs')
        with patch.dict(os.environ, {'CODEX_HOME': str(self.root / 'custom-codex')}):
            self.assertEqual(draft.resolve_renderer(), fallback)

    def test_symlinked_skill_uses_its_source_checkout(self):
        sibling = self.renderer('checkout/skills/wechat-render/scripts/render.mjs')
        link = self.root / 'agent/wechat-draft'
        link.parent.mkdir()
        link.symlink_to(self.script.parents[1], target_is_directory=True)
        with patch.object(draft, '__file__', str(link / 'scripts/wechat_draft.py')):
            self.assertEqual(draft.resolve_renderer(), sibling)

    def test_configure_protects_private_file_and_never_overwrites_existing(self):
        config = self.root / 'private/account.json'
        with patch.object(draft.sys.stdin, 'isatty', return_value=True), \
                patch('builtins.input', return_value='wxoffline'), \
                patch.object(draft.getpass, 'getpass', return_value='offline-test-value'):
            draft.configure(config)
        self.assertEqual(config.stat().st_mode & 0o777, 0o600)
        self.assertEqual(config.parent.stat().st_mode & 0o777, 0o700)
        before = config.read_bytes()
        with self.assertRaisesRegex(draft.DraftError, '已存在'):
            draft.configure(config)
        self.assertEqual(config.read_bytes(), before)


class FakeClient:
    appid = 'wx_offline_test'

    def __init__(self):
        self.calls = []
        self.article = None
        self.fail_add = False
        self.fail_get = False
        self.corrupt_get = False
        self.url = 'https://mmbiz.qpic.cn/offline-test'

    def call(self, endpoint, payload=None, file=None):
        self.calls.append(endpoint)
        if endpoint == 'media/uploadimg':
            return {'url': self.url}
        if endpoint == 'material/add_material':
            return {'media_id': 'cover-1'}
        if endpoint == 'draft/add':
            self.article = payload['articles'][0]
            if self.fail_add:
                raise draft.DraftError('模拟服务端已收到请求，但客户端超时')
            return {'media_id': 'draft-1'}
        if endpoint == 'draft/get':
            if self.fail_get:
                raise draft.DraftError('模拟回读超时')
            article = dict(self.article)
            if self.corrupt_get:
                article['content'] = '<p>内容被截断</p>'
            return {'news_item': [article]}
        raise AssertionError(endpoint)


class DraftTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        (self.root / '图.png').write_bytes(PNG)
        self.source = self.root / 'article.html'
        self.source.write_text('<p>中文正文 &amp; 引文</p><img src="图.png" alt="图一">'
                               '<img src="图.png" alt="同图复用">', encoding='utf-8')
        self.job = self.root / 'job'
        self.args = argparse.Namespace(html=self.source, title='测试标题', cover=self.root / '图.png',
            thumb_media_id=None, author=None, digest=None, source_url=None,
            open_comments=False, fans_only=False, out=self.job)

    def prepared(self):
        draft.prepare(self.args)
        return FakeClient()

    def test_prepare_offline_and_upload_reuses_images_and_draft(self):
        with patch.object(draft.Client, 'call', side_effect=AssertionError('联网')):
            client = self.prepared()
        self.assertTrue((self.job / 'preview.html').exists())
        result = draft.push(self.job, client)
        self.assertEqual(result['status'], 'verified')
        self.assertEqual(client.calls.count('media/uploadimg'), 1)
        self.assertEqual(client.calls.count('material/add_material'), 1)
        self.assertNotIn('assets/', client.article['content'])
        self.assertIn('中文正文', client.article['content'])
        draft.push(self.job, client)
        self.assertEqual(client.calls.count('draft/add'), 1)
        self.assertEqual(client.calls.count('draft/get'), 2)

    def test_custom_output_directory_is_excluded_from_git_with_receipts_and_images(self):
        client = self.prepared()
        draft.push(self.job, client)
        assert_private_outputs_ignored(self, self.root, self.job)

    def test_legacy_job_gets_ignore_protection_when_resumed(self):
        client = self.prepared()
        (self.job / '.gitignore').unlink()
        draft.push(self.job, client)
        assert_private_outputs_ignored(self, self.root, self.job)

    def test_existing_custom_ignore_is_not_overwritten_or_uploaded(self):
        client = self.prepared()
        ignore = self.job / '.gitignore'
        original = '!article.json\n'
        ignore.write_text(original)
        with self.assertRaisesRegex(draft.DraftError, '.gitignore'):
            draft.push(self.job, client)
        self.assertEqual(ignore.read_text(), original)
        self.assertEqual(client.calls, [])

    def test_uncertain_submit_cannot_be_repeated(self):
        client = self.prepared()
        client.fail_add = True
        with self.assertRaises(draft.DraftError):
            draft.push(self.job, client)
        self.assertEqual(draft.read_json(self.job / 'receipt.json')['status'], 'submit_pending')
        client.fail_add = False
        with self.assertRaisesRegex(draft.DraftError, '结果不确定'):
            draft.push(self.job, client)
        self.assertEqual(client.calls.count('draft/add'), 1)

    def test_readback_retry_never_creates_another_draft(self):
        client = self.prepared()
        client.fail_get = True
        with self.assertRaises(draft.DraftError):
            draft.push(self.job, client)
        receipt = draft.read_json(self.job / 'receipt.json')
        self.assertEqual(receipt['media_id'], 'draft-1')
        self.assertEqual(receipt['status'], 'created')
        client.fail_get = False
        draft.push(self.job, client)
        self.assertEqual(client.calls.count('draft/add'), 1)

    def test_modified_content_and_wrong_account_block_reuse(self):
        client = self.prepared()
        draft.push(self.job, client)
        client.appid = 'wx_wrong_account'
        with self.assertRaisesRegex(draft.DraftError, '目标账号'):
            draft.push(self.job, client)
        client.appid = FakeClient.appid
        data = draft.read_json(self.job / 'article.json')
        data['article']['content'] += '<p>后加内容</p>'
        draft.save(self.job / 'article.json', data)
        with self.assertRaisesRegex(draft.DraftError, '任务内容'):
            draft.push(self.job, client)
        self.assertEqual(client.calls.count('draft/add'), 1)

    def test_server_content_loss_is_not_reported_as_verified(self):
        client = self.prepared()
        client.corrupt_get = True
        with self.assertRaisesRegex(draft.DraftError, '回读正文'):
            draft.push(self.job, client)
        self.assertEqual(draft.read_json(self.job / 'receipt.json')['status'], 'created')

    def test_wechat_lazy_image_and_display_size_rewrites_are_equivalent(self):
        before = '<p>正文</p><img src="http://mmbiz.qpic.cn/sz_mmbiz_png/assetA/0?from=appmsg">'
        after = '<p>正文</p><img data-src="https://mmbiz.qpic.cn/sz_mmbiz_png/assetA/640?from=appmsg" class="rich_pages">'
        self.assertEqual(draft.Readback(before).signature(),draft.Readback(after).signature())
        for changed in [after.replace('assetA','assetB'),after.replace('mmbiz.qpic.cn','example.com'),
                        after.replace('sz_mmbiz_png','sz_mmbiz_jpg'),'<p>正文</p>']:
            self.assertNotEqual(draft.Readback(before).signature(),draft.Readback(changed).signature())

    def test_empty_cover_id_requires_visual_evidence_for_exact_returned_cover(self):
        client = self.prepared()
        draft.push(self.job,client)
        receipt = draft.read_json(self.job/'receipt.json')
        actual = dict(client.article,thumb_media_id='',thumb_url='https://mmbiz.qpic.cn/cover-a/0')
        with patch.object(client,'call',return_value={'news_item':[actual]}):
            with self.assertRaisesRegex(draft.DraftError,'封面素材无法核对'):
                draft.verify(client,receipt)
            receipt['cover_verification'] = {'method':'visual','requested_media_id':'cover-1',
                'thumb_url':actual['thumb_url'],'local_cover_sha256':hashlib.sha256(PNG).hexdigest(),
                'readback_sha256':hashlib.sha256(PNG).hexdigest()}
            self.assertEqual(draft.verify(client,receipt)['cover'],'visual')
            for field,value in [('thumb_url','https://mmbiz.qpic.cn/cover-b/0'),('requested_media_id','cover-2')]:
                invalid = dict(receipt,cover_verification={**receipt['cover_verification'],field:value})
                with self.assertRaises(draft.DraftError):draft.verify(client,invalid)
            actual['thumb_media_id']='different-cover-id'
            with self.assertRaises(draft.DraftError):draft.verify(client,receipt)

    def test_final_url_expansion_checked_before_draft_creation(self):
        client = self.prepared()
        client.url = 'https://mmbiz.qpic.cn/' + 'a' * 11000
        with self.assertRaisesRegex(draft.DraftError, '少于 2 万'):
            draft.push(self.job, client)
        self.assertNotIn('draft/add', client.calls)

    def test_remote_images_and_active_html_are_rejected_offline(self):
        for body in ['<img src="https://example.com/a.jpg">',
                     '<script>alert(1)</script>', '<img src="图.png" onerror="alert(1)">',
                     '<p style="background:url(https://example.com)">text</p>']:
            with self.subTest(body=body):
                self.source.write_text(body, encoding='utf-8')
                with self.assertRaises(draft.DraftError):
                    draft.prepare(self.args)
                self.assertFalse(self.job.exists())

    def test_utf8_request_and_redacted_errors(self):
        client = draft.Client('wx_test', 'SECRET_TEST_VALUE')
        client.token = 'TOKEN_TEST_VALUE'
        with patch.object(client.opener, 'open', return_value=io.BytesIO(b'{"media_id":"x"}')) as send:
            client.call('draft/add', {'articles': [{'title': '中文标题'}]})
            payload = send.call_args.args[0].data
            self.assertIn('中文标题'.encode(), payload)
            self.assertNotIn(b'\\u', payload)
        response = {'errcode': 40125, 'errmsg': 'SECRET_TEST_VALUE access_token=TOKEN_TEST_VALUE'}
        with patch.object(client.opener, 'open', return_value=io.BytesIO(json.dumps(response).encode())):
            with self.assertRaises(draft.APIError) as error:
                client.call('draft/count')
            self.assertNotIn('SECRET_TEST_VALUE', str(error.exception))
            self.assertNotIn('TOKEN_TEST_VALUE', str(error.exception))

    def test_no_publish_endpoint(self):
        client = draft.Client('wx_test', 'secret')
        with self.assertRaises(draft.DraftError):
            client.call('freepublish/submit', {'media_id': 'x'})

    def render_fixture(self):
        directory = self.root / 'rendered'
        directory.mkdir()
        (directory / 'assets').mkdir()
        (directory / 'assets/image.png').write_bytes(PNG)
        content = '<section style="color:#333"><p>中文正文</p><img src="assets/image.png"></section>'
        preview = '<html><body><header>测试标题</header><main style="max-width:720px">' + content + '</main></body></html>'
        (directory / 'article.html').write_text(content, encoding='utf-8')
        (directory / 'preview.html').write_text(preview, encoding='utf-8')
        manifest = {'schema_version': 1, 'ready_for_draft': True, 'html': 'article.html',
            'html_sha256': hashlib.sha256(content.encode()).hexdigest(),
            'preview_sha256': hashlib.sha256(preview.encode()).hexdigest(),
            'settings': {'title': '测试标题', 'author': 'Liz', 'cover': 'assets/image.png'},
            'assets': [{'file': 'assets/image.png', 'sha256': hashlib.sha256(PNG).hexdigest()}]}
        draft.save(directory / 'manifest.json', manifest)
        self.args.rendered = directory
        self.args.html = self.args.title = self.args.cover = None
        return directory

    def test_render_manifest_import_preserves_reviewed_layout_and_uploads(self):
        self.render_fixture()
        draft.prepare(self.args)
        preview = (self.job / 'preview.html').read_text()
        self.assertIn('<main style="max-width:720px">', preview)
        self.assertIn('<header>测试标题</header>', preview)
        client = FakeClient()
        draft.push(self.job, client)
        self.assertEqual(client.article['author'], 'Liz')
        self.assertIn('中文正文', client.article['content'])

    def test_rendered_html_and_assets_cannot_change_after_preview(self):
        directory = self.render_fixture()
        original = (directory / 'article.html').read_text()
        (directory / 'article.html').write_text('<p>被修改</p>')
        with self.assertRaisesRegex(draft.DraftError, '文件已改变'):
            draft.prepare(self.args)
        self.assertFalse(self.job.exists())
        (directory / 'article.html').write_text(original)
        (directory / 'assets/image.png').write_bytes(PNG + b'changed')
        with self.assertRaisesRegex(draft.DraftError, '文件已改变'):
            draft.prepare(self.args)
        self.assertFalse(self.job.exists())

    def test_rendered_preview_cannot_change_and_metadata_overrides_need_rerender(self):
        directory = self.render_fixture()
        self.args.title = '新标题'
        with self.assertRaisesRegex(draft.DraftError, '重新渲染'):
            draft.prepare(self.args)
        self.args.title = None
        (directory / 'preview.html').write_text('<p>另一个预览</p>')
        with self.assertRaisesRegex(draft.DraftError, '文件已改变'):
            draft.prepare(self.args)

    def send_fixture(self):
        rendered = self.render_fixture()
        markdown = self.root / 'article.md'
        markdown.write_text('# 测试标题\n\n中文正文', encoding='utf-8')
        args = argparse.Namespace(markdown=markdown, out=self.root / 'pipeline',
            renderer=None, render_config=None, asset_root=None, allow_remote_images=False,
            title=None, author=None, digest=None, cover=None, template=None, theme=None,
            mode=None, source_url=None, template_file=None, thumb_media_id=None)

        def render(render_args):
            shutil.copytree(rendered, render_args.out)
            manifest = draft.read_json(render_args.out / 'manifest.json')
            manifest['source_sha256'] = hashlib.sha256(markdown.read_bytes()).hexdigest()
            draft.save(render_args.out / 'manifest.json', manifest)
            return {'rendered': True}
        return args, render

    def test_send_renders_and_uploads_once_and_reuses_the_same_draft(self):
        args, render = self.send_fixture()
        client = FakeClient()
        with patch.object(draft, 'render_markdown', side_effect=render) as renderer:
            result = draft.send_markdown(args, client)
            second = draft.send_markdown(args, client)
        self.assertEqual(result['status'], 'verified')
        self.assertEqual(result['media_id'], second['media_id'])
        self.assertTrue(Path(result['preview']).is_file())
        self.assertEqual(renderer.call_count, 1)
        self.assertEqual(client.calls.count('draft/add'), 1)
        self.assertEqual(client.calls.count('draft/get'), 2)
        assert_private_outputs_ignored(self, self.root, args.out)

    def test_send_does_not_hide_an_unrelated_existing_output_directory(self):
        args, _ = self.send_fixture()
        args.out.mkdir()
        (args.out / 'user-notes.txt').write_text('preserve these notes')
        client = FakeClient()
        with self.assertRaisesRegex(draft.DraftError, '已包含其他文件'):
            draft.send_markdown(args, client)
        self.assertFalse((args.out / '.gitignore').exists())
        self.assertEqual((args.out / 'user-notes.txt').read_text(), 'preserve these notes')
        self.assertEqual(client.calls, [])

    def test_send_does_not_upload_if_render_is_not_ready(self):
        args, render = self.send_fixture()
        client = FakeClient()

        def incomplete(render_args):
            render(render_args)
            manifest = draft.read_json(render_args.out / 'manifest.json')
            manifest.update(ready_for_draft=False, problems=['缺少封面'])
            draft.save(render_args.out / 'manifest.json', manifest)
        with patch.object(draft, 'render_markdown', side_effect=incomplete):
            with self.assertRaisesRegex(draft.DraftError, '缺少封面'):
                draft.send_markdown(args, client)
        self.assertEqual(client.calls, [])
        self.assertFalse((args.out / 'draft').exists())

    def test_send_keeps_uncertain_submission_blocked_on_retry(self):
        args, render = self.send_fixture()
        client = FakeClient()
        client.fail_add = True
        with patch.object(draft, 'render_markdown', side_effect=render) as renderer:
            with self.assertRaises(draft.DraftError):
                draft.send_markdown(args, client)
            client.fail_add = False
            with self.assertRaisesRegex(draft.DraftError, '结果不确定'):
                draft.send_markdown(args, client)
        self.assertEqual(renderer.call_count, 1)
        self.assertEqual(client.calls.count('draft/add'), 1)

    def test_send_rejects_changed_source_account_and_prepared_content(self):
        args, render = self.send_fixture()
        client = FakeClient()
        with patch.object(draft, 'render_markdown', side_effect=render):
            draft.send_markdown(args, client)
        source = args.markdown.read_text()
        args.markdown.write_text(source + '\n追加正文')
        with self.assertRaisesRegex(draft.DraftError, '原稿、选项或目标账号'):
            draft.send_markdown(args, client)
        args.markdown.write_text(source)
        client.appid = 'wx_other'
        with self.assertRaisesRegex(draft.DraftError, '原稿、选项或目标账号'):
            draft.send_markdown(args, client)
        client.appid = FakeClient.appid
        data = draft.read_json(args.out / 'draft/article.json')
        data['article']['content'] += '<p>被修改</p>'
        draft.save(args.out / 'draft/article.json', data)
        with self.assertRaisesRegex(draft.DraftError, '草稿文件已改变'):
            draft.send_markdown(args, client)
        self.assertEqual(client.calls.count('draft/add'), 1)


if __name__ == '__main__':
    unittest.main()
