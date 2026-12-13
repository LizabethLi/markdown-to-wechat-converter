#!/usr/bin/env python3
"""Register skills from a full checkout; never copy credentials or overwrite skills."""
import argparse
import json
import os
from pathlib import Path
import sys
import uuid

REPO_ROOT = Path(__file__).resolve().parents[1]
SKILLS = ('wechat-render', 'wechat-draft')


def plan_install(destination, names):
    destination = Path(destination).expanduser().resolve()
    plans = []
    for name in dict.fromkeys(names):
        if name not in SKILLS:
            raise ValueError('Unknown skill: ' + name)
        source = REPO_ROOT / 'skills' / name
        if not (source / 'SKILL.md').is_file():
            raise ValueError('Missing skill; keep the full repository: ' + name)
        if destination == source or source in destination.parents:
            raise ValueError('Install into the agent skills directory, outside the source skill.')
        target = destination / name
        if target.is_symlink() and target.resolve() == source.resolve():
            plans.append((source, target, 'already_installed', None))
        elif target.is_symlink() and target.resolve() == (REPO_ROOT / name).resolve():
            plans.append((source, target, 'migrated', os.readlink(target)))
        elif target.exists() or target.is_symlink():
            raise FileExistsError('Existing skill left unchanged: ' + str(target))
        else:
            plans.append((source, target, 'installed', None))
    return destination, plans


def replace_link(target, source):
    temporary = target.parent / ('.skill-link-' + uuid.uuid4().hex)
    try:
        temporary.symlink_to(source, target_is_directory=True)
        os.replace(temporary, target)
    finally:
        if temporary.is_symlink():
            temporary.unlink()


def install(destination, names):
    destination, plans = plan_install(destination, names)
    # Check every destination before registering either skill.
    destination.mkdir(parents=True, exist_ok=True)
    created = []
    try:
        for source, target, status, previous in plans:
            if status == 'installed':
                target.symlink_to(source, target_is_directory=True)
                created.append((target, None))
            elif status == 'migrated':
                link_source = source if os.path.isabs(previous) else os.path.relpath(source, target.parent)
                replace_link(target, link_source)
                created.append((target, previous))
    except OSError:
        for target, previous in reversed(created):
            if previous is None:
                target.unlink()
            else:
                replace_link(target, previous)
        raise
    return [{'skill': source.name, 'path': str(target), 'status': status}
            for source, target, status, _ in plans]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    codex_home = Path(os.getenv('CODEX_HOME') or Path.home() / '.codex').expanduser()
    parser.add_argument('--dest', type=Path, default=codex_home / 'skills',
                        help='Agent skills directory (default: CODEX_HOME/skills or ~/.codex/skills)')
    parser.add_argument('--skill', choices=SKILLS, action='append',
                        help='Install only this skill; repeat to select both')
    args = parser.parse_args()
    try:
        print(json.dumps({'skills': install(args.dest, args.skill or SKILLS)}, ensure_ascii=False, indent=2))
    except (OSError, ValueError) as error:
        print(json.dumps({'error': str(error)}, ensure_ascii=False), file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
