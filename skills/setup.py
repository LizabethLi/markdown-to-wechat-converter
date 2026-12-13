#!/usr/bin/env python3
"""Prepare a private runtime, install dependencies, register skills and show a demo."""
import argparse
from datetime import datetime
import fcntl
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile
import webbrowser

from install import SKILLS, install, plan_install, replace_link

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / '.wechat-tools'
RENDER = ROOT / 'skills/wechat-render'
NODE_VERSION = '22.24.0'
MIN_NODE = (22, 12, 0)


def run(command, **kwargs):
    return subprocess.run([str(part) for part in command], check=True, **kwargs)


def node_version(executable):
    try:
        result = run([executable, '--version'], capture_output=True, text=True, timeout=10)
        match = re.fullmatch(r'v(\d+)\.(\d+)\.(\d+)\s*', result.stdout)
        return tuple(map(int, match.groups())) if match else ()
    except (OSError, subprocess.SubprocessError):
        return ()


def archive_name(system=None, machine=None):
    system = system or platform.system()
    machine = machine or platform.machine()
    os_name = {'Darwin': 'darwin', 'Linux': 'linux'}.get(system)
    arch = {'arm64': 'arm64', 'aarch64': 'arm64', 'x86_64': 'x64', 'AMD64': 'x64'}.get(machine)
    if not os_name or not arch:
        raise ValueError('自动安装目前支持 macOS / Linux / WSL 的 arm64 和 x64。')
    return f'node-v{NODE_VERSION}-{os_name}-{arch}.tar.gz'


def download(url, destination):
    # curl uses the user's existing proxy and TLS settings; do not weaken TLS.
    run(['curl', '--fail', '--location', '--show-error', '--retry', '2',
         '--connect-timeout', '15', '--max-time', '600', url, '--output', destination])


def verify_archive(archive, checksum_text):
    entries = dict((parts[1].lstrip('*'), parts[0]) for line in checksum_text.splitlines()
                   if len(parts := line.split()) == 2)
    digest = entries.get(archive.name, '')
    if not re.fullmatch(r'[a-f0-9]{64}', digest) or hashlib.sha256(archive.read_bytes()).hexdigest() != digest:
        raise ValueError('Node 下载校验失败，未执行下载内容；请重试安装。')


def ensure_node():
    # Prefer a stable existing runtime, not an ephemeral npm exec cache.
    candidates = [RUNTIME / 'node' / 'bin/node']
    system_node = shutil.which('node')
    if system_node and '/_npx/' not in system_node:
        candidates.append(Path(system_node))
    for executable in candidates:
        if node_version(executable) >= MIN_NODE and (executable.parent / 'npm').is_file():
            return executable.resolve(), executable.parent / 'npm'
    filename = archive_name()
    print(f'正在准备项目专用 Node {NODE_VERSION}…', file=sys.stderr, flush=True)
    with tempfile.TemporaryDirectory(prefix='node-download-', dir=RUNTIME) as temporary:
        temporary = Path(temporary)
        archive = temporary / filename
        sums = temporary / 'SHASUMS256.txt'
        base = f'https://nodejs.org/dist/v{NODE_VERSION}/'
        download(base + filename, archive)
        download(base + 'SHASUMS256.txt', sums)
        verify_archive(archive, sums.read_text())
        with tarfile.open(archive, 'r:gz') as bundle:
            bundle.extractall(temporary / 'unpacked', filter='data')
        unpacked = temporary / 'unpacked' / filename.removesuffix('.tar.gz')
        if node_version(unpacked / 'bin/node') < MIN_NODE:
            raise ValueError('下载的 Node 运行时不可用。')
        destination = RUNTIME / 'node'
        if destination.exists():
            # Preserve an old runtime until a new one has been verified.
            backup = RUNTIME / ('node-backup-' + datetime.now().strftime('%Y%m%d-%H%M%S-%f'))
            destination.rename(backup)
        unpacked.rename(destination)
    return destination / 'bin/node', destination / 'bin/npm'


def fingerprint():
    data = (RENDER / 'package.json').read_bytes() + (RENDER / 'package-lock.json').read_bytes()
    data += (platform.system() + platform.machine()).encode()
    return hashlib.sha256(data).hexdigest()


def prepared():
    try:
        state = json.loads((RUNTIME / 'ready.json').read_text())
        return (state.get('fingerprint') == fingerprint()
                and os.access(RUNTIME / 'bin/node', os.X_OK)
                and os.access(RUNTIME / 'bin/python3', os.X_OK)
                and bool(state.get('browser')) and Path(state['browser']).is_file()
                and (RENDER / 'node_modules/playwright/cli.js').is_file()
                and (RENDER / 'node_modules/sharp/package.json').is_file())
    except (OSError, ValueError):
        return False


def environment():
    env = dict(os.environ)
    env['PATH'] = str(RUNTIME / 'bin') + os.pathsep + env.get('PATH', '')
    return env


def prepare_environment():
    if sys.version_info < (3, 12):
        raise ValueError('请使用 bash skills/install.sh 自动准备 Python。')
    RUNTIME.mkdir(parents=True, exist_ok=True)
    (RUNTIME / '.gitignore').write_text('# Local runtimes and private previews.\n*\n')
    with (RUNTIME / 'setup.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if prepared():
            return environment()
        node, npm = ensure_node()
        (RUNTIME / 'bin').mkdir(exist_ok=True)
        replace_link(RUNTIME / 'bin/node', node)
        replace_link(RUNTIME / 'bin/python3', Path(sys.executable).resolve())
        env = environment()
        print('正在安装渲染依赖…', file=sys.stderr, flush=True)
        run([node, npm.resolve(), 'ci', '--prefix', RENDER, '--no-fund', '--no-audit'], env=env, stdout=sys.stderr)
        print('正在准备 Chromium…', file=sys.stderr, flush=True)
        run([node, RENDER / 'node_modules/playwright/cli.js', 'install', 'chromium'], env=env, stdout=sys.stderr)
        # Check an actual browser launch before reporting the installation ready.
        run([node, '-e', "require('playwright').chromium.launch({headless:true}).then(b=>b.close()).catch(e=>{console.error(e.message);process.exit(1)})"],
            cwd=RENDER, env=env)
        browser = run([node, '-p', "require('playwright').chromium.executablePath()"],
                      cwd=RENDER, env=env, capture_output=True, text=True).stdout.strip()
        state = {'fingerprint': fingerprint(), 'node': str(node), 'python': str(Path(sys.executable).resolve()), 'browser': browser}
        temporary = RUNTIME / 'ready.json.tmp'
        temporary.write_text(json.dumps(state, indent=2) + '\n')
        temporary.replace(RUNTIME / 'ready.json')
        return env


def demo(env, open_preview=True):
    output = RUNTIME / 'previews' / datetime.now().strftime('example-%Y%m%d-%H%M%S-%f')
    result = run([RUNTIME / 'bin/node', RENDER / 'scripts/render.mjs', '--input',
                  RENDER / 'assets/example.md', '--out', output], env=env, capture_output=True, text=True)
    data = json.loads(result.stdout)
    preview = Path(data['preview'])
    if open_preview:
        webbrowser.open(preview.as_uri())
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    codex_home = Path(os.getenv('CODEX_HOME') or Path.home() / '.codex').expanduser()
    parser.add_argument('--dest', type=Path, default=codex_home / 'skills')
    parser.add_argument('--skill', choices=SKILLS, action='append')
    parser.add_argument('--no-open', action='store_true')
    parser.add_argument('--no-preview', action='store_true')
    parser.add_argument('--no-register', action='store_true')
    args = parser.parse_args()
    try:
        # Fail on conflicting installations before downloading or changing files.
        if not args.no_register:
            plan_install(args.dest, args.skill or SKILLS)
        env = prepare_environment()
        preview = demo(env, not args.no_open and sys.stdout.isatty()) if not args.no_preview else None
        records = install(args.dest, args.skill or SKILLS) if not args.no_register else []
        print(json.dumps({'installed': True, 'skills': records, 'preview': preview and preview['preview'],
                          'next': '让 agent 使用 wechat-render 排版你的文章；上传时使用 wechat-draft。'}, ensure_ascii=False, indent=2))
        print('准备完成。对 agent 说：用 wechat-render 帮我排版这篇文章，先给我预览。')
        print('需要公众号草稿时，账号所有人可运行：' + shlex.join(['bash', str(ROOT / 'skills/run.sh'), 'draft', 'configure']))
        print('已有会话若尚未发现 Skill，请按客户端方式重新加载技能或新开会话。')
        return 0
    except (OSError, ValueError, subprocess.SubprocessError, tarfile.TarError) as error:
        print('安装未完成：' + str(error), file=sys.stderr)
        print('保留现有账号配置和 Skill。网络/系统依赖问题解决后重跑同一条安装命令。', file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
