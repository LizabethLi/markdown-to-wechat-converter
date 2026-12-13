#!/usr/bin/env python3
"""Prepare and create one WeChat draft; Python 3 standard library only."""
import argparse
import fcntl
import getpass
import hashlib
import html
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import uuid

DEFAULT_CONFIG = Path.home() / '.config/wechat-draft/account.json'
OUTPUT_IGNORE = '# Generated private article files.\n*\n'
ALLOWED_ENDPOINTS = {
    'stable_token', 'draft/count', 'draft/get', 'draft/add',
    'media/uploadimg', 'material/add_material',
}


class DraftError(Exception):
    pass


class APIError(DraftError):
    pass


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True).encode('utf-8')


def save(path, value):
    path = Path(path)
    fd, temporary = tempfile.mkstemp(dir=path.parent, prefix='.wechat-')
    try:
        with os.fdopen(fd, 'wb') as stream:
            stream.write(encode(value))
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def protect_output(directory):
    """Keep generated articles out of Git without changing existing user rules."""
    ignore = directory / '.gitignore'
    try:
        with ignore.open('x', encoding='utf-8') as stream:
            stream.write(OUTPUT_IGNORE)
    except FileExistsError:
        if ignore.is_symlink() or not ignore.is_file() or ignore.read_text(encoding='utf-8') != OUTPUT_IGNORE:
            raise DraftError('输出目录已有不同的 .gitignore，已保留原文件并停止；请先确认该任务目录的忽略规则。')


def credentials(path):
    appid, secret = os.getenv('WECHAT_APP_ID'), os.getenv('WECHAT_APP_SECRET')
    if appid or secret:
        if not (appid and secret):
            raise DraftError('WECHAT_APP_ID 与 WECHAT_APP_SECRET 必须成对提供。')
    else:
        if not path.is_file():
            raise DraftError('未配置账号。请在自己的终端运行 configure。')
        if path.stat().st_mode & 0o077:
            raise DraftError('凭证文件权限过宽，请先设为 chmod 600。')
        data = read_json(path)
        appid, secret = data.get('appid'), data.get('secret')
    if not isinstance(appid, str) or not appid.startswith('wx') or not secret:
        raise DraftError('账号配置缺少有效的 AppID / AppSecret。')
    return appid, secret


def configure(path):
    if path.exists():
        raise DraftError('凭证文件已存在；请在本机编辑已有配置，不会自动覆盖。')
    if not sys.stdin.isatty():
        raise DraftError('请在自己的交互终端运行 configure，密钥不要发到聊天里。')
    appid = input('公众号 AppID: ').strip()
    secret = getpass.getpass('AppSecret（隐藏输入）: ').strip()
    if not re.fullmatch(r'wx[0-9a-zA-Z]+', appid) or not secret:
        raise DraftError('AppID 或 AppSecret 为空/格式不正确。')
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    # Exclusive creation prevents overwriting a config created by another process.
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, 'wb') as stream:
        stream.write(encode({'appid': appid, 'secret': secret}))
    return {'configured': True, 'appid': appid, 'config': str(path)}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Client:
    def __init__(self, appid, secret):
        self.appid, self.secret, self.token = appid, secret, ''
        self.opener = urllib.request.build_opener(NoRedirect())

    def redact(self, text):
        for value in (self.secret, self.token):
            if value:
                text = text.replace(value, '[redacted]')
        return re.sub(r'(?i)(access_token|secret)=\S+', r'\1=[redacted]', text)

    def call(self, endpoint, payload=None, file=None):
        if endpoint not in ALLOWED_ENDPOINTS:
            raise DraftError('不支持该 API。')
        query = {}
        if endpoint != 'stable_token':
            if not self.token:
                result = self.call('stable_token', {
                    'grant_type': 'client_credential', 'appid': self.appid,
                    'secret': self.secret, 'force_refresh': False,
                })
                self.token = result.get('access_token', '')
                if not self.token:
                    raise DraftError('鉴权响应未返回 token。')
            query['access_token'] = self.token
        if endpoint == 'material/add_material':
            query['type'] = 'image'
        url = 'https://api.weixin.qq.com/cgi-bin/' + endpoint
        if query:
            url += '?' + urllib.parse.urlencode(query)
        headers = {}
        body = None
        if file:
            data, mime, suffix = image_data(Path(file), endpoint == 'media/uploadimg')
            boundary = 'wechat' + uuid.uuid4().hex
            body = (f'--{boundary}\r\nContent-Disposition: form-data; name="media"; '
                    f'filename="image{suffix}"\r\nContent-Type: {mime}\r\n\r\n').encode()
            body += data + f'\r\n--{boundary}--\r\n'.encode()
            headers['Content-Type'] = 'multipart/form-data; boundary=' + boundary
        elif payload is not None:
            body = encode(payload)
            headers['Content-Type'] = 'application/json; charset=utf-8'
        try:
            request = urllib.request.Request(url, data=body, headers=headers)
            with self.opener.open(request, timeout=45) as response:
                result = json.loads(response.read().decode('utf-8'))
        except (OSError, ValueError, urllib.error.URLError):
            # Never expose an exception URL: it can contain the access token.
            raise DraftError(f'{endpoint}: 网络或响应异常；未自动重试。') from None
        if not isinstance(result, dict):
            raise DraftError(f'{endpoint}: 响应格式异常；未自动重试。')
        if result.get('errcode') not in (None, 0):
            message = self.redact(str(result.get('errmsg', '')))
            raise APIError(f'{endpoint}: 微信错误 {result["errcode"]}: {message}')
        return result


def image_data(path, body_image):
    data = path.read_bytes()
    if data.startswith(b'\x89PNG\r\n\x1a\n'):
        mime, suffix = 'image/png', '.png'
    elif data.startswith(b'\xff\xd8\xff'):
        mime, suffix = 'image/jpeg', '.jpg'
    elif not body_image and data.startswith((b'GIF87a', b'GIF89a')):
        mime, suffix = 'image/gif', '.gif'
    elif not body_image and data.startswith(b'BM'):
        mime, suffix = 'image/bmp', '.bmp'
    else:
        raise DraftError(f'图片格式不支持：{path.name}；正文只支持 JPG/PNG。')
    if (body_image and len(data) >= 1_000_000) or len(data) > 10_000_000:
        raise DraftError(f'图片超限：{path.name}；正文 <1 MB，封面 ≤10 MB。')
    return data, mime, suffix


class ArticleHTML(HTMLParser):
    TAGS = set('section div p span h1 h2 h3 h4 h5 h6 strong b em i u s del '
               'blockquote ul ol li pre code table thead tbody tfoot tr td th '
               'br hr img a sup sub figure figcaption'.split())
    VOID = {'br', 'hr', 'img'}
    ATTRS = {'style', 'href', 'src', 'alt', 'title', 'width', 'height', 'colspan',
             'rowspan', 'align', 'start'}

    def __init__(self, transform_image=lambda src: src):
        super().__init__(convert_charrefs=True)
        self.transform_image = transform_image
        self.parts, self.text, self.images, self.stack = [], [], [], []

    def handle_starttag(self, tag, attrs):
        if tag not in self.TAGS:
            raise DraftError(f'不支持 HTML 标签 <{tag}>；请使用正文片段与行内样式。')
        values = {}
        for key, value in attrs:
            if key not in self.ATTRS or value is None or key in values:
                raise DraftError(f'不支持或重复的 HTML 属性：{key}')
            if key == 'style' and re.search(r'url\s*\(|expression|@import|\\', value, re.I):
                raise DraftError('样式不能引用外部资源或脚本。')
            if key == 'href' and not (value.startswith('#') or
                    urllib.parse.urlsplit(value).scheme in ('https', 'http')):
                raise DraftError('链接必须为 HTTP(S) 地址或页面锚点。')
            if key == 'src' and tag != 'img':
                raise DraftError('src 只允许用于 img。')
            values[key] = value
        if tag == 'img':
            if not values.get('src'):
                raise DraftError('正文图片缺少 src。')
            values['src'] = self.transform_image(values['src'])
            self.images.append(values['src'])
        self.parts.append('<' + tag + ''.join(
            f' {key}="{html.escape(value, quote=True)}"' for key, value in values.items()) + '>')
        if tag not in self.VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag in self.VOID:
            return
        if not self.stack or self.stack.pop() != tag:
            raise DraftError('HTML 标签未正确闭合。')
        self.parts.append(f'</{tag}>')

    def handle_data(self, data):
        self.text.append(data)
        self.parts.append(html.escape(data))

    def handle_decl(self, decl):
        raise DraftError('请输入 HTML 正文片段，不包含 DOCTYPE/html/head/body。')

    def result(self, content):
        self.feed(content)
        self.close()
        if self.stack:
            raise DraftError('HTML 标签未闭合。')
        return ''.join(self.parts)


def validate_article(article):
    for key, limit in [('title', 32), ('author', 16), ('digest', 120)]:
        value = article.get(key, '')
        if not isinstance(value, str) or len(value) > limit:
            raise DraftError(f'{key} 超过 {limit} 字或类型不正确；不自动截断。')
    if not article.get('title', '').strip():
        raise DraftError('标题不能为空。')
    content = article.get('content', '')
    if not content.strip() or len(content) >= 20_000 or len(content.encode()) >= 1_000_000:
        raise DraftError('正文需非空、少于 2 万字符且小于 1 MB；不自动截断。')
    source = article.get('content_source_url', '')
    if source and (len(source.encode()) > 1024 or
                   urllib.parse.urlsplit(source).scheme not in ('http', 'https')):
        raise DraftError('阅读原文需为 HTTP(S) URL，且不超过 1 KB。')


def local_image(src, base):
    parsed = urllib.parse.urlsplit(src)
    if parsed.scheme or parsed.netloc or parsed.query or parsed.fragment:
        raise DraftError('正文图片必须使用本地路径，请先下载远程图片。')
    return (base / urllib.parse.unquote(parsed.path)).resolve()


def prepare(args):
    render_data = None
    if getattr(args, 'rendered', None):
        render_data = load_rendered(args.rendered.resolve())
        if any(getattr(args, key, None) for key in ('html', 'title', 'cover', 'thumb_media_id', 'author', 'digest', 'source_url', 'open_comments', 'fans_only')):
            raise DraftError('--rendered 使用预览中的元数据；修改标题、封面或作者后请重新渲染。')
        manifest, directory = render_data
        settings = manifest['settings']
        args.html = directory / manifest['html']
        for key in ('title', 'author', 'digest', 'thumb_media_id', 'source_url'):
            setattr(args, key, settings.get(key))
        args.cover = directory / settings['cover'] if settings.get('cover') else None
        args.open_comments = settings.get('open_comments', False)
        args.fans_only = settings.get('fans_only', False)
    if not args.html or not args.title or not (args.cover or args.thumb_media_id):
        raise DraftError('请提供 --html、--title 和 --cover/--thumb-media-id；或使用 --rendered 导入完整渲染目录。')
    source = args.html.resolve()
    assets = {}

    def collect(path, body_image):
        data, _, suffix = image_data(path, body_image)
        name = 'assets/' + hashlib.sha256(data).hexdigest() + suffix
        assets[name] = data
        return name

    parser = ArticleHTML(lambda src: collect(local_image(src, source.parent), True))
    content = parser.result(source.read_text(encoding='utf-8'))
    article = {'article_type': 'news', 'title': args.title, 'content': content,
               'need_open_comment': int(args.open_comments),
               'only_fans_can_comment': int(args.fans_only)}
    for key, value in [('author', args.author), ('digest', args.digest),
                       ('content_source_url', args.source_url)]:
        if value is not None:
            article[key] = value
    if args.fans_only and not args.open_comments:
        raise DraftError('--fans-only 必须与 --open-comments 一起使用。')
    validate_article(article)
    cover = collect(args.cover.resolve(), False) if args.cover else None
    if args.thumb_media_id is not None:
        if not args.thumb_media_id.strip():
            raise DraftError('永久封面素材 ID 不能为空。')
        article['thumb_media_id'] = args.thumb_media_id
    job = args.out.resolve()
    job.mkdir(parents=True, exist_ok=False)
    protect_output(job)
    (job / 'assets').mkdir()
    for name, data in assets.items():
        (job / name).write_bytes(data)
    save(job / 'article.json', {'article': article, 'cover': cover})
    preview = (
        '<!doctype html><html lang="zh-CN"><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<body style="max-width:680px;margin:32px auto;padding:0 20px">'
        '<h1>' + html.escape(args.title) + '</h1>' + content + '</body></html>')
    if render_data:
        original = source.read_text(encoding='utf-8')
        rendered_preview = (directory / 'preview.html').read_text(encoding='utf-8')
        if rendered_preview.count(original) != 1:
            raise DraftError('渲染预览与正文不一致，请重新渲染。')
        preview = rendered_preview.replace(original, content, 1)
        save(job / 'render-manifest.json', manifest)
    (job / 'preview.html').write_text(preview, encoding='utf-8')
    return {'prepared': True, 'job': str(job), 'title': args.title,
            'body_images': len(parser.images), 'preview': str(job / 'preview.html')}


def load_rendered(directory):
    manifest = read_json(directory / 'manifest.json')
    if manifest.get('schema_version') != 1:
        raise DraftError('不支持的渲染清单版本。')
    if not manifest.get('ready_for_draft'):
        raise DraftError('渲染结果尚不可上传：' + '；'.join(manifest.get('problems', [])))

    def verified_file(name, digest):
        file = (directory / name).resolve()
        if not file.is_relative_to(directory.resolve()) or not digest:
            raise DraftError('渲染清单的路径或校验值无效。')
        if hashlib.sha256(file.read_bytes()).hexdigest() != digest:
            raise DraftError('渲染文件已改变，请重新渲染后上传。')
        return file

    verified_file(manifest['html'], manifest['html_sha256'])
    verified_file('preview.html', manifest['preview_sha256'])
    known_assets = set()
    for asset in manifest['assets']:
        verified_file(asset['file'], asset['sha256'])
        known_assets.add(asset['file'])
    if manifest['settings'].get('cover') and manifest['settings']['cover'] not in known_assets:
        raise DraftError('封面未包含在渲染资源清单中。')
    parser = ArticleHTML()
    parser.result((directory / manifest['html']).read_text(encoding='utf-8'))
    if not set(parser.images).issubset(known_assets):
        raise DraftError('正文包含未校验的图片，请重新渲染。')
    original = (directory / manifest['html']).read_text(encoding='utf-8')
    if (directory / 'preview.html').read_text(encoding='utf-8').count(original) != 1:
        raise DraftError('渲染预览与正文不一致，请重新渲染。')
    return manifest, directory


def resolve_renderer(explicit=None):
    renderer = explicit or os.getenv('WECHAT_RENDER_SCRIPT')
    if renderer:
        script = Path(renderer).expanduser()
        if not script.is_file():
            raise DraftError('指定的 wechat-render 不存在；请检查 --renderer 或 WECHAT_RENDER_SCRIPT。')
        return script.resolve()
    # Resolve the skill symlink first so a full-repository installation works
    # from any agent's skills directory, without depending on a personal path.
    sibling = Path(__file__).resolve().parents[2] / 'wechat-render/scripts/render.mjs'
    codex_home = Path(os.getenv('CODEX_HOME') or Path.home() / '.codex').expanduser()
    for script in (sibling, codex_home / 'skills/wechat-render/scripts/render.mjs'):
        if script.is_file():
            return script.resolve()
    raise DraftError('未找到 wechat-render。请保留完整项目，或用 --renderer 指定 render.mjs。')


def render_markdown(args):
    script = resolve_renderer(args.renderer)
    command = ['node', str(script.resolve()), '--input', str(args.markdown.resolve()), '--out', str(args.out.resolve())]
    for key in ('title', 'author', 'digest', 'cover', 'template', 'theme', 'mode', 'source_url', 'template_file', 'thumb_media_id'):
        value = getattr(args, key, None)
        if value is not None:
            command.extend(['--' + key.replace('_', '-'), str(value)])
    if args.render_config:
        command.extend(['--config', str(args.render_config)])
    for root in args.asset_root or []:
        command.extend(['--asset-root', str(root)])
    if args.allow_remote_images:
        command.append('--allow-remote-images')
    # argv avoids shell interpolation of article titles and file names.
    completed = subprocess.run(command, capture_output=True, text=True, check=False)
    if completed.returncode:
        raise DraftError('本地渲染失败：' + completed.stderr.strip()[-4000:])
    return json.loads(completed.stdout)


def send_request(args, appid):
    source = args.markdown.resolve()
    source_text = source.read_bytes().decode('utf-8').removeprefix('\ufeff')
    options = {}
    for key in ('title', 'author', 'digest', 'template', 'theme', 'mode', 'source_url', 'thumb_media_id'):
        options[key] = getattr(args, key, None)
    files = {}
    for key in ('cover', 'render_config', 'template_file', 'renderer'):
        value = getattr(args, key, None)
        options[key] = str(Path(value).expanduser().resolve()) if value else None
        if value and key != 'renderer':
            files[key] = hashlib.sha256(Path(options[key]).read_bytes()).hexdigest()
    if not options['render_config']:
        config_file = source.parent / 'wechat.config.json'
        files['default_render_config'] = hashlib.sha256(config_file.read_bytes()).hexdigest() if config_file.is_file() else None
    options['asset_root'] = [str(Path(root).resolve()) for root in args.asset_root or []]
    options['allow_remote_images'] = args.allow_remote_images
    return {'source': str(source), 'source_sha256': hashlib.sha256(source_text.encode()).hexdigest(),
            'appid': appid, 'options': options, 'file_hashes': files}


def send_markdown(args, client):
    """Render, prepare and push one frozen version, resumable in the same directory."""
    request = send_request(args, client.appid)
    fingerprint = hashlib.sha256(encode(request)).hexdigest()
    root = args.out.resolve()
    root.mkdir(parents=True, exist_ok=True)
    with (root / '.send.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise DraftError('此版本正在处理，请等待原进程。') from None
        state_path = root / 'pipeline.json'
        if state_path.exists():
            state = read_json(state_path)
            if state.get('request_fingerprint') != fingerprint:
                raise DraftError('原稿、选项或目标账号与此版本不符；修改后的文章请使用新的 --out 目录。')
            protect_output(root)
        else:
            if any(file.name not in ('.send.lock', '.gitignore') for file in root.iterdir()):
                raise DraftError('--out 已包含其他文件，请使用新的版本目录。')
            protect_output(root)
            state = {'schema_version': 1, 'request_fingerprint': fingerprint, 'request': request}
            save(state_path, state)
        rendered = root / 'rendered'
        job = root / 'draft'
        if not rendered.exists():
            render_args = argparse.Namespace(**vars(args))
            render_args.out = rendered
            render_markdown(render_args)
        manifest, _ = load_rendered(rendered)
        if manifest.get('source_sha256') != request['source_sha256']:
            raise DraftError('渲染期间原稿发生变化，请使用新版本目录重新处理。')
        if state.get('prepared_fingerprint'):
            _, current = load_job(job)
            if current != state['prepared_fingerprint']:
                raise DraftError('此版本的草稿文件已改变，停止上传。请使用新的版本目录。')
        else:
            if job.exists():
                raise DraftError('上次草稿准备未完整结束。此阶段尚未提交微信，请使用新的版本目录。')
            prepare(argparse.Namespace(rendered=rendered, out=job, html=None, title=None, cover=None,
                thumb_media_id=None, author=None, digest=None, source_url=None,
                open_comments=False, fans_only=False))
            _, state['prepared_fingerprint'] = load_job(job)
            save(state_path, state)
        result = push(job, client)
        return {**result, 'preview': str(rendered / 'preview.html'), 'job': str(job)}


def load_job(job):
    data = read_json(job / 'article.json')
    article = data['article']
    validate_article(article)
    hashes = {}

    def check(src, body_image=True):
        path = local_image(src, job)
        if not path.is_relative_to(job.resolve()):
            raise DraftError('任务图片路径超出任务目录。')
        blob, _, _ = image_data(path, body_image)
        hashes[src] = hashlib.sha256(blob).hexdigest()
        return src

    ArticleHTML(check).result(article['content'])
    if data.get('cover'):
        check(data['cover'], False)
    elif not article.get('thumb_media_id'):
        raise DraftError('缺少封面或永久封面素材 ID。')
    fingerprint = hashlib.sha256(encode([data, hashes])).hexdigest()
    return data, fingerprint


def image_identity(url):
    """Normalize only observed WeChat CDN display rewrites, not arbitrary URLs."""
    parts = urllib.parse.urlsplit(url)
    match = re.fullmatch(r'/((?:sz_)?mmbiz_(?:png|jpg|jpeg|gif))/([^/]+)/(?:0|640)', parts.path)
    if parts.scheme in ('http', 'https') and parts.netloc == 'mmbiz.qpic.cn' and match:
        return urllib.parse.urlunsplit(('https', parts.netloc,
            f'/{match[1]}/{match[2]}/0', parts.query, parts.fragment))
    return url


class Readback(HTMLParser):
    """Ignore server-added attributes but compare text and actual image sources."""
    def __init__(self, content):
        super().__init__(convert_charrefs=True)
        self.text, self.images = [], []
        self.feed(content)

    def handle_data(self, data):
        self.text.append(data)

    def handle_starttag(self, tag, attrs):
        if tag == 'img':
            values = dict(attrs)
            self.images.append(values.get('data-src') or values.get('src', ''))

    def signature(self):
        return re.sub(r'\s+', '', ''.join(self.text)), [image_identity(url) for url in self.images]


def verify(client, receipt):
    remote = client.call('draft/get', {'media_id': receipt['media_id']})
    items = remote.get('news_item', [])
    expected = receipt['uploaded_article']
    if len(items) != 1 or items[0].get('title') != expected['title']:
        raise DraftError('草稿已创建，但回读标题或篇数不一致。')
    if Readback(items[0].get('content', '')).signature() != Readback(expected['content']).signature():
        raise DraftError('草稿已创建，但回读正文文字或图片不一致，请检查微信后台。')
    cover_method = 'media_id'
    if items[0].get('thumb_media_id') != expected['thumb_media_id']:
        # Some accounts return an empty ID and a newly cropped JPEG thumb_url.
        # Never accept a URL merely because it exists: require a recorded visual
        # check tied to this exact upload and returned cover URL.
        proof = receipt.get('cover_verification', {})
        if (items[0].get('thumb_media_id') or proof.get('method') != 'visual'
            or proof.get('requested_media_id') != expected['thumb_media_id']
            or not items[0].get('thumb_url') or proof.get('thumb_url') != items[0]['thumb_url']
            or not re.fullmatch(r'[a-f0-9]{64}', proof.get('local_cover_sha256', ''))
            or not re.fullmatch(r'[a-f0-9]{64}', proof.get('readback_sha256', ''))):
            raise DraftError('草稿已创建，但回读封面素材无法核对；若 thumb_media_id 为空，请检查 thumb_url 的裁剪封面并记录校验。')
        cover_method = 'visual'
    return {'title': True, 'text': True, 'body_images': len(Readback(expected['content']).images),
            'cover': cover_method}


def push(job, client):
    data, fingerprint = load_job(job)
    receipt_path = job / 'receipt.json'
    with (job / '.push.lock').open('a') as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise DraftError('此任务正在上传，请等待原进程。') from None
        receipt = read_json(receipt_path) if receipt_path.exists() else {
            'fingerprint': fingerprint, 'appid': client.appid,
            'title': data['article']['title'], 'status': 'uploading', 'images': {},
        }
        if receipt['fingerprint'] != fingerprint or receipt['appid'] != client.appid:
            raise DraftError('任务内容或目标账号与回执不符；保留原任务，准备新的任务目录。')
        protect_output(job)
        if receipt.get('status') == 'submit_pending':
            raise DraftError('上次提交结果不确定。请先检查微信草稿箱；不会重复新建。')
        if not receipt.get('media_id'):
            save(receipt_path, receipt)

            def upload(src):
                if src not in receipt['images']:
                    result = client.call('media/uploadimg', file=local_image(src, job))
                    url = result.get('url')
                    if not url or urllib.parse.urlsplit(url).scheme not in ('http', 'https'):
                        raise DraftError('图片上传响应缺少有效 URL。')
                    receipt['images'][src] = url
                    save(receipt_path, receipt)
                return receipt['images'][src]

            article = dict(data['article'])
            article['content'] = ArticleHTML(upload).result(article['content'])
            validate_article(article)
            if data.get('cover'):
                if not receipt.get('cover_media_id'):
                    result = client.call('material/add_material', file=job / data['cover'])
                    if not result.get('media_id'):
                        raise DraftError('封面上传未返回永久素材 ID。')
                    receipt['cover_media_id'] = result['media_id']
                    save(receipt_path, receipt)
                article['thumb_media_id'] = receipt['cover_media_id']
            receipt.update(status='submit_pending', uploaded_article=article)
            save(receipt_path, receipt)
            # Keep pending on any ambiguous response, including API errors.
            # This deliberately trades a manual check for avoiding duplicate drafts.
            result = client.call('draft/add', {'articles': [article]})
            if not result.get('media_id'):
                raise DraftError('提交未返回草稿 ID，结果不确定，请检查微信草稿箱。')
            receipt.update(status='created', media_id=result['media_id'])
            save(receipt_path, receipt)
        receipt['verification'] = verify(client, receipt)
        receipt['status'] = 'verified'
        save(receipt_path, receipt)
        return {key: receipt[key] for key in ('status', 'title', 'appid', 'media_id')}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=DEFAULT_CONFIG)
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('configure', help='在用户终端隐藏输入密钥，保存本机配置')
    sub.add_parser('doctor', help='检查鉴权与草稿读取，不上传文章')
    for command, help_text in [('render', '调用 wechat-render，生成本地 Markdown 预览'),
                               ('send', '连续渲染、创建草稿并回读校验；不发表或群发')]:
        render = sub.add_parser(command, help=help_text)
        render.add_argument('--markdown', type=Path, required=True)
        render.add_argument('--out', type=Path, required=True)
        render.add_argument('--renderer')
        render.add_argument('--render-config', type=Path)
        render.add_argument('--asset-root', type=Path, action='append')
        render.add_argument('--allow-remote-images', action='store_true')
        for key in ('title', 'author', 'digest', 'cover', 'template', 'theme', 'mode', 'source-url', 'template-file', 'thumb-media-id'):
            render.add_argument('--' + key)
    prep = sub.add_parser('prepare', help='离线准备 HTML 和图片，生成预览')
    inputs = prep.add_mutually_exclusive_group(required=True)
    inputs.add_argument('--html', type=Path)
    inputs.add_argument('--rendered', type=Path)
    prep.add_argument('--title')
    cover = prep.add_mutually_exclusive_group()
    cover.add_argument('--cover', type=Path)
    cover.add_argument('--thumb-media-id')
    prep.add_argument('--author')
    prep.add_argument('--digest')
    prep.add_argument('--source-url')
    prep.add_argument('--open-comments', action='store_true')
    prep.add_argument('--fans-only', action='store_true')
    prep.add_argument('--out', type=Path, required=True)
    sub.add_parser('push', help='上传并回读检查，复用该任务的回执').add_argument(
        '--job', type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.command == 'configure':
            result = configure(args.config.expanduser())
        elif args.command == 'render':
            result = render_markdown(args)
        elif args.command == 'prepare':
            result = prepare(args)
        else:
            client = Client(*credentials(args.config.expanduser()))
            if args.command == 'send':
                result = send_markdown(args, client)
            elif args.command == 'doctor':
                count = client.call('draft/count')
                if not isinstance(count.get('total_count'), int):
                    raise DraftError('草稿计数响应异常，无法确认读取权限。')
                result = {'connected': True, 'appid': client.appid,
                          'draft_count': count['total_count'],
                          'note': '已验证鉴权和草稿读取；上传及新建权限尚未验证。'}
            else:
                result = push(args.job.resolve(), client)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (DraftError, OSError, ValueError, KeyError, TypeError) as error:
        # Structural/config exceptions must not include values from credential files.
        message = str(error) if isinstance(error, DraftError) else '文件、配置或任务格式错误，请检查路径与输入。'
        print(json.dumps({'error': message}, ensure_ascii=False), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
