#!/usr/bin/env bash
set -euo pipefail

# Works both as `bash skills/install.sh` and as the README's curl | bash entry.
wechat_install_dir=""
wechat_ref="main"
wechat_setup_args=()
while [ "$#" -gt 0 ]; do
    case "$1" in
        --dir|--ref|--dest|--skill)
            [ "$#" -ge 2 ] || { echo "缺少参数值：$1" >&2; exit 1; }
            case "$1" in
                --dir) wechat_install_dir="$2" ;;
                --ref) wechat_ref="$2" ;;
                *) wechat_setup_args+=("$1" "$2") ;;
            esac
            shift 2 ;;
        --no-open|--no-preview|--no-register) wechat_setup_args+=("$1"); shift ;;
        --help)
            echo '自动下载/安装微信 Skills 并生成预览。'
            echo '选项：--dir 项目目录 --ref 分支/提交 --dest agent技能目录 --skill wechat-render|wechat-draft'
            echo '      --no-open --no-preview --no-register'
            exit 0 ;;
        *) echo "未知参数：$1" >&2; exit 1 ;;
    esac
done

case "$(uname -s)" in Darwin|Linux) ;; *) echo '请在 macOS、Linux 或 Windows 的 WSL 中运行。' >&2; exit 1 ;; esac
command -v curl >/dev/null || { echo '当前系统缺少 curl，无法下载安装包。' >&2; exit 1; }
wechat_script="${BASH_SOURCE[0]:-}"
wechat_local_root=""
if [ -n "$wechat_script" ] && [ -f "$wechat_script" ]; then
    wechat_local_root="$(CDPATH= cd -- "$(dirname -- "$wechat_script")/.." && pwd -P)"
fi
if [ -z "$wechat_install_dir" ] && [ -f "$wechat_local_root/skills/setup.py" ]; then
    wechat_install_dir="$wechat_local_root"
fi
wechat_install_dir="${wechat_install_dir:-${XDG_DATA_HOME:-$HOME/.local/share}/markdown-to-wechat-converter}"

wechat_stage=""
cleanup() { if [ -n "$wechat_stage" ] && [ -d "$wechat_stage" ]; then rm -rf -- "$wechat_stage"; fi; }
trap cleanup EXIT
if [ ! -e "$wechat_install_dir" ]; then
    case "$wechat_ref" in *[!a-zA-Z0-9._/-]*|'') echo '无效的 --ref。' >&2; exit 1 ;; esac
    mkdir -p -- "$(dirname -- "$wechat_install_dir")"
    wechat_stage="$(mktemp -d "$(dirname -- "$wechat_install_dir")/.wechat-install.XXXXXX")"
    echo '正在下载完整项目…'
    curl --fail --location --show-error --retry 2 --connect-timeout 15 \
        "https://codeload.github.com/LizabethLi/markdown-to-wechat-converter/tar.gz/$wechat_ref" \
        --output "$wechat_stage/source.tar.gz"
    mkdir "$wechat_stage/source"
    tar -xzf "$wechat_stage/source.tar.gz" --strip-components=1 -C "$wechat_stage/source"
    [ -f "$wechat_stage/source/skills/setup.py" ] || { echo '下载的版本尚未包含 Skill 安装入口。' >&2; exit 1; }
    # Never overwrite a directory that appeared while downloading.
    [ ! -e "$wechat_install_dir" ] || { echo '目标目录已出现，保留原内容并停止。' >&2; exit 1; }
    mkdir -- "$wechat_install_dir"
    cp -R "$wechat_stage/source/." "$wechat_install_dir/"
elif [ ! -f "$wechat_install_dir/skills/setup.py" ]; then
    echo "目标目录不是本工具的安装目录，已保留：$wechat_install_dir" >&2
    exit 1
fi
wechat_install_dir="$(CDPATH= cd -- "$wechat_install_dir" && pwd -P)"
wechat_runtime="$wechat_install_dir/.wechat-tools"
mkdir -p "$wechat_runtime"
printf '# Local runtimes and private previews.\n*\n' > "$wechat_runtime/.gitignore"

wechat_python=""
for candidate in "$wechat_runtime/bin/python3" python3 python3.13 python3.12; do
    if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 12))' >/dev/null 2>&1; then
        wechat_python="$(command -v "$candidate")"
        break
    fi
done
if [ -z "$wechat_python" ]; then
    echo '正在准备项目专用 Python 3.12…'
    if [ ! -x "$wechat_runtime/uv/uv" ]; then
        curl --fail --location --show-error --retry 2 --connect-timeout 15 \
            https://astral.sh/uv/install.sh --output "$wechat_runtime/uv-install.sh"
        UV_INSTALL_DIR="$wechat_runtime/uv" UV_NO_MODIFY_PATH=1 UV_NO_INSTALLER_METADATA=1 sh "$wechat_runtime/uv-install.sh"
    fi
    export UV_PYTHON_INSTALL_DIR="$wechat_runtime/python"
    export UV_PYTHON_BIN_DIR="$wechat_runtime/python-bin"
    export UV_CACHE_DIR="$wechat_runtime/uv-cache"
    "$wechat_runtime/uv/uv" python install 3.12
    wechat_python="$("$wechat_runtime/uv/uv" python find --managed-python 3.12)"
fi
"$wechat_python" "$wechat_install_dir/skills/setup.py" ${wechat_setup_args[@]+"${wechat_setup_args[@]}"}
