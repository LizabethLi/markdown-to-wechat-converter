# Markdown Publishing Toolkit — Markdown to WeChat, Substack, LinkedIn & X

[🌐 在线体验 / Live app](https://lizabethli.github.io/markdown-to-wechat-converter/)

一个免费的浏览器 Markdown 排版工具，把单份文稿整理成适合**微信公众号、Substack、LinkedIn 和 X** 的可复制发布格式。

Free browser-based Markdown formatter for WeChat Official Accounts, Substack, LinkedIn Articles, and X Articles or threads. Preserve local images, LaTeX math, Mermaid diagrams, tables, code highlighting, and article structure in a copy-and-paste workflow.

中文名称：**Markdown 发布工具箱**；原项目名称为 `markdown-to-wechat-converter`，现有仓库地址和 GitHub Pages URL 暂时保持不变。

提供网页版和本地 Agent Skills 两种使用方式，共用微信模板与渲染代码：

| 使用方式 | 适合的任务 | 入口 |
| --- | --- | --- |
| 网页版 | 微信、Substack、LinkedIn、X 多渠道预览和复制 | [在线体验](https://lizabethli.github.io/markdown-to-wechat-converter/) · [网页使用说明](#网页版) |
| Skill 版 | 让 agent 处理本地文章，生成微信排版预览，按需创建公众号草稿 | [安装与使用](#skill-版) |

网页版由你检查、复制并粘贴到目标平台。Skill 版目前聚焦微信，提供独立的排版与草稿上传能力；最终发表或群发由用户在微信后台完成。

---

## 渠道发布指南

- [工具说明：功能、费用与隐私](https://lizabethli.github.io/markdown-to-wechat-converter/about/)
- [Markdown 转微信公众号排版](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/)
- [Obsidian Markdown 转微信公众号：本地图片、公式与 Mermaid](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/obsidian/)
- [Markdown to Substack Converter](https://lizabethli.github.io/markdown-to-wechat-converter/substack/)
- [Markdown to LinkedIn Article Formatter](https://lizabethli.github.io/markdown-to-wechat-converter/linkedin/)
- [Markdown to X Article and Thread Generator](https://lizabethli.github.io/markdown-to-wechat-converter/x-article-thread/)

渠道页中的按钮会通过 `?channel=` 参数打开主转换器并预选对应渠道；进入编辑器后切换渠道不会刷新页面。

产品说明与渠道页提供静态问答、JSON-LD、Markdown 替代版本、[llms.txt](https://lizabethli.github.io/markdown-to-wechat-converter/llms.txt) 和 sitemap，便于搜索与 AI 工具读取。修改公开页面后运行 `python3 scripts/build-discovery.py` 同步生成文件；维护、部署及 AI 来源访问统计说明见 [AI 搜索可发现性](docs/ai-discovery.md)。

---

## 支持的输出渠道

### 1. WeChat
输出微信公众号友好的富文本 HTML：
- 保留主题色、模板、代码高亮、数学公式、Mermaid 图表
- 支持直接把截图或本地图片粘贴进 Markdown 编辑框
- “复制样式”会尽量把正文和图片本体一起写入剪贴板，再粘贴到公众号编辑器

### 2. Substack
生成接近 Substack 默认文章主题的预览和富文本内容：
- 选择 `中文` 时只输出中文原稿
- 选择 `English` 时只输出英文译稿
- 不再自动把中英文拼接在同一篇内容中
- 图片、数学公式、Mermaid 图表和表格会在复制时转换为可移植图片

### 3. LinkedIn
使用独立的 LinkedIn Article 排版预览：
- 保留标题、段落、列表、引用、链接和代码结构
- 图片、数学公式、Mermaid 图表和表格会在复制时一并处理
- 与 Substack 复用 Markdown 解析，但不再共用渠道或预览样式

### 4. X Article + Thread
输出一份完整的 X 发布包：
- X Article：保留标题、小标题、粗体和列表，支持富文本复制
- 主 Thread：AI 生成一段简短推荐，并列出文章要点
- 要点 Thread：每个 Bullet Point 单独展开为一条 post
- 自动编号 `1/N`, `2/N`, `3/N`，并限制每条不超过 280 字符
- 遵循全局语言开关，生成对应语言的 Article 和 Thread

X 推荐语和要点只会在点击 `✨ 生成 X Article + Thread` 后生成；选择 `English` 时，正文翻译仍会调用 OpenRouter。

注意：[X Articles](https://help.x.com/en/using-x/articles) 的发布资格目前限于 X Premium、Premium+、Premium Business 和 Premium Organizations。

---

## 主要能力

- 支持标准 Markdown
- WeChat 渠道支持模板化排版
- 模板与颜色分开选择；颜色支持常用色和可点选的色盘，无需输入色号
- 选好颜色后可「标为常用色」，保存在当前浏览器；在「我的常用色」中点选即可复用，再次点击收藏按钮可取消
- 编辑区与预览区铺满工作区，中间竖线可拖拽调宽，双击恢复等宽；拖窄时操作项自动换行，左右栏头保持对齐，宽度比例会保存在当前浏览器
- 支持数学公式（MathJax）
- 支持 Mermaid 图表
- 支持代码高亮
- 支持全局 `中文 / English` 单语言输出切换
- 支持 Markdown 远程图片、相对路径图片和直接粘贴的本地图片
- 富文本复制时自动内嵌浏览器可读取的图片；无法跨域读取时保留原图片地址并提示
- 支持通过 OpenRouter 翻译内容、生成 X 推荐语和提取文章要点
- 支持多平台 copy/paste-ready 输出

---

## WebMCP（实验性）

页面会在支持 WebMCP 的浏览器中注册三个工具，让浏览器里的 AI Agent 直接调用现有转换器：

- `convert_markdown`：转换 WeChat、Substack、LinkedIn 或 X 内容
- `list_supported_channels`：查询渠道、别名和输出格式
- `list_wechat_templates`：查询微信模板

`convert_markdown` 支持 `zh / en` 语言、微信模板和主题、X AI 生成，并同时返回渠道原始输出、`preview_html` 和结构化数据。Substack 与 LinkedIn 是独立渠道，并返回各自的预览样式。

本地图片短引用只能访问当前页面中已加载的图片；如果引用尚未解析，工具会返回明确错误，不会输出失效图片。

WebMCP 目前仍是实验性浏览器能力，需要安全上下文和支持 `document.modelContext` 的浏览器。不支持时页面会自动跳过注册，普通转换和复制功能不受影响。

---

## 使用方式

### 网页版

直接打开[在线工具](https://lizabethli.github.io/markdown-to-wechat-converter/)，无需安装本地 Skill、Node.js 或 Python。也可下载项目后在浏览器中打开 `index.html`，macOS 命令为：

```bash
open index.html
```

1. 在左侧输入 Markdown
2. 选择输出渠道
3. 选择 `中文` 或 `English` 输出语言
4. 如需英文或 AI 生成，配置 OpenRouter
5. 查看右侧预览并直接复制到目标平台

### Skill 版

**最省事的方式：把下面这段话复制给你的 agent。**

> 帮我安装这个项目的 wechat-render 和 wechat-draft：https://github.com/LizabethLi/markdown-to-wechat-converter 。使用仓库的 `skills/install.sh` 自动准备环境，并注册到你使用的技能目录；保留已有账号配置。安装后跑一遍自带示例，把预览和下一步使用方法给我。

**也可以在终端只粘贴这一条命令**（默认注册到 Codex）：

```bash
bash -c 'set -o pipefail; curl -fsSL https://raw.githubusercontent.com/LizabethLi/markdown-to-wechat-converter/main/skills/install.sh | bash'
```

它会下载完整项目，自动准备所需的 Python、Node、渲染依赖和 Chromium，注册两个 Skill，并生成示例预览；在交互终端中会尝试打开预览。默认安装到 `~/.local/share/markdown-to-wechat-converter`（可用 `--dir` 改位置）。运行环境放在项目的 `.wechat-tools/`，不会修改系统默认 Node 或 shell 启动配置。首次安装需要联网，macOS / Linux 可用，Windows 请在 WSL 中执行。

**已经下载了项目？** 在项目目录执行同一个入口即可：

```bash
bash skills/install.sh
```

以后直接对 agent 说：

> 用 wechat-render 帮我把这篇 Markdown 排成公众号文章，先给我预览。

> 用 wechat-draft，把我选定的文章和封面放进公众号草稿箱。

| Skill | 作用 |
| --- | --- |
| [wechat-render](skills/wechat-render/SKILL.md) | 选模板和颜色，生成包含图片、公式、图表的本地预览，无需公众号账号 |
| [wechat-draft](skills/wechat-draft/SKILL.md) | 上传图片和封面、创建公众号草稿并回读检查，最终发表仍在微信后台完成 |

首次上传时，让 agent 引导账号所有人在本机输入 AppID 和 AppSecret。密钥隐藏输入并保存在仓库外的 `~/.config/wechat-draft/account.json`，已有配置不会被覆盖。不要把密钥发进聊天。

安装器会复用已准备好的环境，保留其他来源的同名 Skill；如果客户端未自动发现新 Skill，重新加载技能或新开会话即可。自定义 agent 目录、命令行操作、更新与故障排查见 [Skill 使用说明](skills/USAGE.md)。

### 科研精选模板

在 WeChat 渠道的「选模板」下拉框选择「科研精选」，再点击「加载示例」即可查看阅读清单样稿。「选颜色」可单独选择常用色，或点击「色盘选色」旁的色块直接挑选；选好后自动应用并保存在当前浏览器。切换模板保留当前颜色；「薄荷青」是现有可选颜色之一。

- `#` 为带浅色背景与粗侧线的栏目标题，`##` 为二级标题，`###` 为论文或博客条目标题。
- 正文使用 15px 字号；`**加粗**`、链接、标题底色与侧线随主题色变化。
- `[lead]` 段落生成小字号栏目导语，`>` 生成正文大小的引用块。
- 图片不自动显示文件名或 alt 为图注。请在图片下另写一段 `*图：图片说明。*`。
- 「加载示例」会替换编辑框内容；仅切换模板或颜色不会替换正文。栏目介绍、公众号名片与二维码不自动插入正文。

### 图片说明

- 可点击“选择本地图片”，也可把图片直接粘贴或拖入左侧编辑框（单张不超过 10 MB）。剪贴板提供图片文件、Base64 文本或仅含图片的 HTML 时都能识别；左侧只保留短引用，预览和复制图文时再自动使用内嵌图片。
- 从 Obsidian 复制的 `![[Pasted image.png]]` 只包含附件名；页面会提示缺图。选择或拖入同名本地文件后，短引用保持不变，图片会加载到当前页面中。
- 也可继续使用 `![图片描述](https://example.com/image.png)` 或仓库内相对路径。
- WeChat、Substack 与 LinkedIn 支持从预览区直接复制图文；Substack 与 LinkedIn 的 Markdown 表格会复制为图片。
- X Article 的图片、表格、公式、Mermaid 和代码块会整理为编号素材，需要在 X 中按顺序上传。
- 远程图片服务器如果禁止跨域读取，工具无法把图片本体写入剪贴板，但仍会保留原地址并显示提示。

---

## 翻译与 AI 配置（OpenRouter）

在页面顶部点击 `⚙️` 可配置：
- OpenRouter API Key
- 模型
- 额外翻译要求（可选，用于补充术语表和语言风格）

这些信息会保存在浏览器 localStorage。

设置面板会显示项目当前使用的只读内置翻译规则：中文翻译为英文、保留 Markdown 结构、不改动代码/公式/URL，并且只返回译文。额外翻译要求会与这些规则一起发送，不会覆盖内置规则。

同一篇原稿的英文译文会在渠道之间复用；切换 WeChat、Substack、LinkedIn 或 X 不会重复翻译。修改原稿或保存新的翻译设置后会重新翻译。翻译期间预览区会显示进度并暂时禁用复制；请求失败会显示 OpenRouter 的状态和重新翻译按钮，失败结果不会进入缓存。

如果没有配置翻译：
- `中文` 模式仍可在所有渠道直接使用
- 选择 `English` 时页面会提示配置 OpenRouter API Key
- X Article + Thread 会提供本地预览；配置 API Key 并点击生成按钮后，AI 才会生成推荐语和要点

---

## 代码结构

```text
markdown-to-wechat-converter/
├── index.html                  # 网页入口
├── js/                         # 网页逻辑、模板和共享 Markdown 渲染
│   └── templates/
├── styles/                     # 网页样式
├── assets/                     # 网页与示例素材
├── skills/                     # 所有 Skill、安装和启动代码
│   ├── install.sh              # 复制粘贴安装入口，也支持本地安装
│   ├── setup.py                # 自动准备运行环境、依赖与示例预览
│   ├── install.py              # 注册技能与迁移旧目录链接
│   ├── run.sh / run.py         # 使用项目运行环境启动功能
│   ├── wechat-render/          # 排版 Skill、渲染脚本与测试
│   ├── wechat-draft/           # 草稿 Skill、上传脚本与测试
│   ├── tests/                  # 安装与启动流程测试
│   └── USAGE.md                # 进阶使用说明
├── tests/                      # 网页回归测试
├── scripts/                    # 站点维护脚本
└── .wechat-tools/              # 自动生成的本地运行环境与预览，不进 Git
```

网页版与 Skill 共用 `js/` 里的微信模板和转换器。Skill 的运行环境与私密产物集中在忽略目录中；安装器会下载完整项目，用户不需要自行拼装这些目录。

---

## 架构说明

### WeChat 路径
- `markdown-converter.js` 负责把 Markdown 渲染成公众号风格 HTML
- `template-manager.js` + `js/templates/*` 负责模板切换

### 其他平台路径
- `channel-converter.js` 维护统一的 formatter registry
- 每个 channel 都定义自己的：
  - 输出格式
  - 预览模式
  - 复制按钮文案
  - 提醒文案

这样后续新增渠道（比如 Medium、Notion、Slack）时，只需要新增一个 formatter adapter。

---

## 发布前的核心功能回归

修改模板、渲染或复制流程时，要用相同输入对比待发布版本与上一个线上版本，覆盖原有模板和新增模板。

1. 运行 `node --test tests/*.test.js`。
2. 用本地 HTTP 服务打开 `tests/browser-wechat-core-regression.html`。它会在独立 iframe 中逐个模板检查：光标处拖图、同名 Obsidian 图片原位补全、粘贴图片、内嵌图片复制数据、真实 MathJax 公式渲染，以及代码高亮、换行和缩进。测试只捕获复制数据，不写入系统剪贴板。
3. 对照新旧版本实际预览，检查小图不被放大、宽图适配、长公式和长代码的显示，再分别复制同一份图文到微信草稿中核对。

自动检查通过不能代替真实浏览器拖拽与微信粘贴验收。核心功能出现异常或真实粘贴尚未验证时，暂停部署。

Skill 的安装保护、草稿流程和渲染测试：

```bash
python3 -m unittest discover -s skills/tests -p 'test_*.py'
python3 -m unittest discover -s skills/wechat-draft/scripts -p 'test_*.py'
.wechat-tools/bin/node --test skills/wechat-render/tests/*.test.mjs
```

Python 测试使用临时配置和模拟微信接口；渲染测试使用隔离 Chromium。它们不会向真实公众号上传文章。

---

## 适合继续扩展的方向

- 给 LinkedIn 加 hook / CTA / hashtag 策略
- 给 X Article 加封面图和发布链接占位
- 新增 Medium / Notion / Slack formatter
- 增加“只输出英文 / 只输出中文 / bilingual”切换
- 把平台策略抽成更细的 formatter pipeline

---

## 注意事项

- WeChat 复制时建议使用“粘贴并保留格式”
- 浏览器内直连 API Key 仅适合个人本地使用
- 若要减少密钥暴露，可把翻译切到代理模式

---

## License

MIT
