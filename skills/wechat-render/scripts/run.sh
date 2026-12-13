#!/usr/bin/env bash
set -euo pipefail
wechat_script_dir="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
exec bash "$wechat_script_dir/../../run.sh" render "$@"
