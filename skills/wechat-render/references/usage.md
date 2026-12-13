# 文章、配置和输出

一篇文章可以放在任意本地目录：

```text
my-article/
├── article.md
├── cover.jpg
├── images/
│   └── diagram.png
├── wechat.config.json       可选，重复使用的模板/作者配置
└── build/                  每次渲染使用新子目录
```

文章可以使用 YAML 元数据；不提供时，从开头的一级标题推断标题。只有开头一级标题与文章标题相同才移出正文，其他栏目一级标题保留。

每个新输出目录自带忽略全部内容的 `.gitignore`，防止正文、图片与记录本机路径的清单被普通 `git add` 收录。不要删除它或强制添加私人产物；它不能移除已经跟踪的文件。草稿准备和上传任务目录也使用相同保护，继续旧任务时会补上缺失的忽略文件。

```markdown
---
title: 一篇本地文章
author: Liz
cover: cover.jpg
template: wechat-research
theme: blue
---

# 一篇本地文章

## 小标题

正文与 **加粗**。

![图注](images/diagram.png)
```

可选字段：`digest`、`source_url`、`thumb_media_id`、`mode`（compact/standard）、`open_comments`、`fans_only`、`asset_roots`（路径数组）、`template_file`。正文中的其他 YAML 元数据只移出正文，不作为接口字段。上传前标题最多 32 字、作者 16 字、摘要 120 字；不自动缩短这些内容。

同目录 `wechat.config.json` 使用相同字段；配置文件内的路径相对于配置文件，文章元数据中的路径相对于文章，命令中的路径相对于调用目录。例如：

```json
{
  "author": "Liz",
  "template": "wechat-research",
  "theme": "blue",
  "asset_roots": ["images", "attachments"]
}
```

完整参数用 `bash scripts/run.sh --help` 查看。`--config` 可指定另一份 JSON。命令行优先于文章 YAML；YAML 优先于配置文件。支持五种内置模板，`--list-templates` 会返回实际模板和颜色列表。

默认模板长文超过草稿 HTML 长度限制时，经用户同意可在文章 YAML 或配置 JSON 中设置 `"simplify_styles": true`。此选项仅支持 `wechat-default`，继续调用原项目渲染器，统一容器的默认文字样式、合并标题样式，将链接边框改为浏览器原生下划线，并精简图片圆角、图注斜体等装饰。文字、链接地址、图片和图注保留；这是有意简化的排版变体，清单会记录选项并提示。它不保证所有长文都能符合限制，仍需检查最终上传长度。

## 图片、公式与自定义模板

- 标准 Markdown 图片、Base64 图片、Obsidian `![[图片.png]]` 均可处理。Obsidian `|宽度` 由当前模板的响应式图片样式接管，并返回提示。目录搜索只发生在显式给定的 `asset_roots`；找到多个同名附件时停止。
- 浏览器旧稿中的 `local-image://` 引用依赖当时的内存，必须先保存图片为文件，不能从新会话恢复。
- 原稿有远程图片时，使用 `--allow-remote-images` 下载；只有这一步可访问远程图片。浏览器自身不加载外部资源。下载失败则停止，避免导出缺图正文。
- 静态 WebP/AVIF/SVG 等格式转成 PNG；大图必要时转 JPEG 并缩小。正文图片小于 1 MB，封面小于 10 MB。转换过程创建副本；多页/动画图片报错，避免把动画默默变成首帧。
- MathJax、Mermaid、语法高亮和 Chromium 从本机已安装依赖加载。公式或图表语法失败会停止导出，不输出报错占位文字。公式/图表截图为 PNG，普通表格保留 HTML。
- 自定义模板通过 `--template-file /path/templates.json` 导入，使用项目 `CustomTemplateManager.exportDefinitions(...)` 产生的 `{schemaVersion:1,templates:[...]}` 格式，再用 `--template 自定义id` 指定。不会自动读取其他浏览器的 localStorage。
- 保留原项目渲染约定，例如 `[lead]` 为导语，删除线降级为普通文字；此工具不承担文章改写。

## 与 wechat-draft 衔接

按仓库 README 安装后，也可始终从 `wechat-draft` 进入。以下命令从仓库根目录运行：

```bash
bash skills/run.sh draft render --markdown /absolute/article.md --out /absolute/build/v1 --cover /absolute/cover.jpg --template wechat-research --theme blue
bash skills/run.sh draft prepare --rendered /absolute/build/v1 --out /absolute/wechat-jobs/v1
bash skills/run.sh draft push --job /absolute/wechat-jobs/v1
```

前两步都不需要公众号凭证。`render` 可用 `--render-config` 指定渲染配置；上传器的全局 `--config` 仍指公众号凭证文件，两者用途不同。未显式指定渲染器时优先使用同仓库的 `wechat-render`，再查找 `CODEX_HOME/skills`（默认 `~/.codex/skills`）；也可用 `--renderer` 或 `WECHAT_RENDER_SCRIPT` 指定路径。

上传器会校验清单中的正文、预览和图片，沿用预览元数据。要改标题、作者或封面，先重新渲染；不要在上传时悄悄覆盖已预览的信息。

草稿 API 的最终 HTML 长度校验包含替换后的微信图片 URL；即使渲染本地检查通过，接近限制时也可能在替换 URL 后超限。发生时保留输出与上传回执，调整后作为新的明确版本处理，不能直接截断。

## 验证与维护

- `npm test`：本 skill 的文件、资源与真实 Chromium 渲染测试（安装后的 Node 位于仓库 `.wechat-tools/bin/`）。
- 仓库根目录 `node --test tests/*.test.js`：原网页转换器的回归测试。
- `python3 -m unittest discover -s /absolute/wechat-draft/scripts -p 'test_*.py'`：草稿上传器的离线测试。
- 改动模板或渲染器后，还需检查导出预览与微信后台实际草稿。离线测试不能证明账号权限或微信最终样式。
