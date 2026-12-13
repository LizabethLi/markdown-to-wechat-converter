#!/usr/bin/env bash
set -euo pipefail
wechat_skills_dir="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
wechat_root="$(CDPATH= cd -- "$wechat_skills_dir/.." && pwd -P)"
if [ ! -x "$wechat_root/.wechat-tools/bin/python3" ] || [ ! -x "$wechat_root/.wechat-tools/bin/node" ]; then
    bash "$wechat_skills_dir/install.sh" --no-open --no-preview --no-register >&2
fi
exec "$wechat_root/.wechat-tools/bin/python3" "$wechat_skills_dir/run.py" "$@"
