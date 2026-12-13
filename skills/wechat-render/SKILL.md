---
name: wechat-render
description: 使用本地 Markdown Publishing Toolkit 的微信模板，将 Markdown、附件、公式和 Mermaid 渲染为可预览、可交给 wechat-draft 上传的 HTML 与图片文件。适用于本地文章写完后的公众号排版和预览。
---

# 本地微信排版

复用本项目的五种微信模板、主题色与渲染器，将本地文章导出为 `article.html`、`preview.html`、`assets/` 和 `manifest.json`。本 skill 只渲染；用户要求放进草稿箱时继续使用已安装的 `wechat-draft`。

## 运行方式

定位本 `SKILL.md` 所在的真实目录（解析安装软链接），使用其中 `scripts/run.sh` 的绝对路径。输入、附件和输出路径按用户任务目录解析，不切换到资源目录写稿。

```bash
bash /absolute/wechat-render/scripts/run.sh --list-templates
bash /absolute/wechat-render/scripts/run.sh --input /absolute/article.md --out /absolute/build/article-v1 --template wechat-research --theme blue
```

启动入口会自动使用项目专用运行环境；首次缺少环境时调用安装流程，后续锁文件变化时更新依赖。安装整个工具只需运行仓库的 `bash skills/install.sh`，详见 [README](../../README.md#skill-版)。渲染器复用仓库 `js/`，不能只复制单个 Skill 目录。

依赖准备需要联网，遵循环境网络与浏览器执行权限；普通本地文章渲染不访问网络，使用隔离 Chromium，不读取用户 Chrome 登录状态。执行环境阻止下载或启动时，按标准工具权限机制请求运行。

模板：`wechat-default` 默认、`wechat-minimal` 极简、`wechat-magazine` 杂志、`wechat-editorial` 纸页观察、`wechat-research` 科研精选。颜色支持内置主题名或十六进制色值。用户没指定时读取文章配置；不要为了排版改写文章。

配置、附件与命令参数详见 [references/usage.md](references/usage.md)。先读取指定原稿，核对标题、图片、公式和图表，避免把示例或历史文章当成用户要处理的稿件。

## 工作流

1. Markdown 保留在原位置。元数据可来自文章 YAML、同目录的 `wechat.config.json` 或命令参数。优先级为命令参数、文章元数据、配置文件、默认值；相对附件路径以文章目录为准。
2. 运行渲染器，输出到新版本目录，不覆盖旧预览或已上传任务。默认不联网下载文章图片；原稿包含 HTTP(S) 图片且用户已要求处理整篇文章时，使用 `--allow-remote-images` 下载，遇到网络权限限制按工具要求处理。缺图不能静默删图。Obsidian 附件通过 `--asset-root` 指定搜索目录，重名时要求明确路径。
3. 检查命令输出的 `problems`、`warnings` 和 `ready_for_draft`，打开/检查预览，核对正文、图表、代码缩进和手机宽度。公式与 Mermaid 会转成 PNG；超限图片会生成压缩副本，原文件保留。动画/多页图片需要用户明确静态版本。
4. 缺封面或超过草稿长度限制时仍保留本地预览，但不能继续上传。不截断正文，不自动拆篇。根据错误调整元数据、图片或样式后新建渲染目录。`ready_for_draft` 只是本地检查，最终替换微信图片 URL 后仍会再次校验长度。
5. 用户只要预览时，返回预览链接并结束。用户已明确要求上传时，读取 `wechat-draft`，用 `prepare --rendered` 导入此目录，再上传其生成的任务目录；无需再次请求相同上传授权。

`article.html` 是预览内的同一份正文。`manifest.json` 记录正文、预览和图片的 SHA-256；不要手改输出后沿用旧清单。修改原稿后重新渲染，继续旧上传时复用原任务回执。

交付给用户预览路径、所用模板和颜色、实际阻断项/图片转换提示；只有草稿 API 已返回 ID 且回读通过后，才说“已进入草稿箱”。
