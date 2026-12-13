#!/usr/bin/env python3
"""Use the prepared project runtime from any working directory or agent link."""
import os
import sys

from setup import ROOT, RUNTIME, demo, prepare_environment


def main():
    if len(sys.argv) < 2 or sys.argv[1] in ('-h', '--help'):
        print('用法：bash skills/run.sh render <参数> | draft <子命令与参数> | demo')
        return 0
    action, args = sys.argv[1], sys.argv[2:]
    if action not in ('render', 'draft', 'demo'):
        print('未知命令：' + action, file=sys.stderr)
        return 2
    env = prepare_environment()
    if action == 'demo':
        result = demo(env, open_preview=sys.stdout.isatty())
        print(result['preview'])
        return 0
    if action == 'render':
        command = [str(RUNTIME / 'bin/node'), str(ROOT / 'skills/wechat-render/scripts/render.mjs'), *args]
    else:
        command = [sys.executable, str(ROOT / 'skills/wechat-draft/scripts/wechat_draft.py'), *args]
    os.execvpe(command[0], command, env)


if __name__ == '__main__':
    sys.exit(main())
