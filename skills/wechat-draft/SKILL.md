---
name: wechat-draft
description: 将现成文章排版并上传到微信公众号草稿箱，处理封面、正文图片、账号配置和上传校验。用于“把这篇文章放进公众号草稿箱”等请求，不包含发表或群发。
---

# 微信公众号草稿箱

把用户指定的文章渲染为适合微信的 HTML，上传图片并创建一篇图文草稿。上传脚本使用 Python 3.10+ 标准库和 POSIX 文件锁，运行于 macOS / Linux（Windows 使用 WSL）；Markdown 模板渲染使用同仓库或已安装的 `wechat-render`，终点为公众号后台可查看的草稿。完整仓库安装方式见 [README](../../README.md#skill-版)。

## 首次配置

未配置账号时，读取 [references/setup.md](references/setup.md)，帮助用户找到开发者平台中的 AppID、AppSecret、API IP 白名单和接口权限。用户在自己的终端运行 `configure`，密钥通过隐藏输入保存到本机；不要让用户在聊天里粘贴 AppSecret，不读取或展示凭证文件内容。

脚本路径相对于本 skill 的真实目录定位，文章与产物路径相对于用户任务目录定位。以下命令中的 `RUNNER` 指 `scripts/run.sh` 的绝对路径；该入口自动使用安装器准备的 Python 和 Node，不需要用户手动切换版本。首次缺少环境时会调用仓库安装流程，下载与浏览器运行遵循环境权限。

```bash
bash RUNNER configure
bash RUNNER doctor
```

`doctor` 只获取稳定版 token 并读取草稿总数。成功表示鉴权和草稿读取可用，不能据此声称上传或新建权限已验证。缺少权限或白名单时按实际错误修复，不建议用户为了草稿上传直接升级账号或付费认证。管理员实名与认证要求见配置指南。

## 准备文章

### Markdown 优先使用本地渲染器

当输入为本地 Markdown 时，读取已安装的 `wechat-render/SKILL.md`，复用其中的模板、主题和图片处理能力。不要由模型另写一份近似 HTML 代替既有模板。用户已明确要求“渲染完直接放草稿箱”时，使用 `send` 连续完成渲染、草稿准备、上传和回读，不人为停在预览等待确认：

```bash
bash RUNNER send --markdown /absolute/article.md --out /absolute/wechat-jobs/article-v1 --cover /absolute/cover.jpg --template wechat-research --theme blue
```

`send` 的输出目录包含 `rendered/`（预览和图片）、`draft/`（上传任务和回执）、`pipeline.json`。同一版本重复执行会复用已渲染快照和已创建草稿；原稿、选项或账号变化时要求新目录，提交结果不确定时停止重发。此版本中的图片与模板也是当时的快照；改图片、模板或项目代码后要采用新版本目录重新渲染。不要删除回执或换目录来重试结果不明的提交。

用户要求“先看预览”时只运行 `render`，随后用户说“上传这个预览”则用下面的 `prepare --rendered` 和 `push`，不重新渲染已选定的预览：

```bash
bash RUNNER render --markdown /absolute/article.md --out /absolute/build/article-v1 --cover /absolute/cover.jpg --template wechat-research --theme blue
bash RUNNER prepare --rendered /absolute/build/article-v1 --out /absolute/wechat-jobs/article-v1
```

模板、作者、封面等也可来自文章 YAML 或同目录 `wechat.config.json`。`--render-config` 指渲染配置；全局 `--config` 指公众号凭证，不能混用。`render` 和 `prepare` 不需要公众号凭证，`send` 和 `push` 需要。渲染器优先使用显式 `--renderer` 或 `WECHAT_RENDER_SCRIPT`；未指定时寻找同仓库的 `wechat-render`，再查找 `CODEX_HOME/skills`（默认 `~/.codex/skills`）。显式路径错误会停止，不切换到其他版本。

`prepare --rendered` 校验正文、预览与图片的哈希，沿用预览中的元数据与版式。如果 `ready_for_draft=false`，先处理其列出的缺封面或超限问题。要修改已预览文章的标题、作者或封面，重新渲染，不在导入时覆盖。渲染器未安装时先定位该 skill；找不到则报告缺失，仍可按下面的 HTML 输入流程准备用户已有的 HTML。

### 已有 HTML 或其他文本输入

1. 确认指定文章、目标账号、标题和封面。已有上下文足够时直接使用；缺少封面时询问用户，或使用用户已授权生成/选择的图片，不随意选择无关图片。不自动改写文章，也不自动把资料库中的其他稿件上传。
2. 已有 HTML 输入保留可用的排版，使用 UTF-8 **正文片段**。纯文本可先保存为 Markdown 并使用本地渲染器；保留段落、引文、链接、列表、表格、图片、代码与事实细节。标题单独传递，不在正文重复文章标题。遇到无法直接呈现的嵌入对象，先转成用户可检查的图片，不能静默丢弃。
3. 使用行内 CSS。默认正文 16px、行高 1.8、段后 16px；图片 `max-width:100%;height:auto`。不要嵌入脚本、页面外壳、外部样式表或依赖 class 的样式。小标题、代码和表格以手机阅读为准。普通外链能否点击受微信限制，保留文字来源；“阅读原文”可单独指定。
4. HTML 的每个 `img src` 指向本地文件，相对路径以 HTML 文件所在目录解析。在线图片先下载到任务目录，再替换为本地路径；已有微信图片地址也需获取本地图片后重新上传。正文图为 JPG/PNG 且小于 1 MB；封面为 BMP/PNG/JPEG/GIF 且不超过 10 MB。超限时先制作压缩副本并检查清晰度，保留原图。
5. 运行离线准备命令，生成独立的任务目录。该步骤不需要凭证，也不联网：

```bash
bash RUNNER prepare --html /absolute/article.html --title '文章标题' --cover /absolute/cover.jpg --out /absolute/wechat-jobs/article-v1
```

可选参数：`--author`、`--digest`、`--source-url`；已有同一账号的永久封面素材可用 `--thumb-media-id` 替代 `--cover`。不提供摘要则由微信按其规则生成，不擅自捏造作者。需要评论时显式加 `--open-comments`，仅粉丝评论再加 `--fans-only`。

准备目录包含 `preview.html`、`article.json` 和图片副本。检查预览与原文的文字、标题层级、图片数量和路径；无需为每次正常上传强制引入审批。用户已说“放进草稿箱”且材料明确，即已授权创建草稿；只要求预览/评估/制作 skill 时完成本地工作，不上传示例。

## 上传与回读

```bash
bash RUNNER push --job /absolute/wechat-jobs/article-v1
```

脚本上传正文图、上传永久封面、替换图片地址、调用 `draft/add`，再通过 `draft/get` 检查标题、正文文字与图片地址。`receipt.json` 保存 AppID、素材 ID、草稿 ID 和进度，不含 token 或 AppSecret。

- 同一任务目录再次执行会复用已上传图片和已创建草稿。收到草稿 ID 后回读失败时，只重试回读。
- 如果 `draft/add` 超时或响应无法判定，保留 `submit_pending` 并停止；先在公众平台草稿箱人工查验。不要删除回执、另建目录或盲目重发来绕过不确定状态。只有确认没有草稿并取得重新创建授权后，才可建立新的任务目录重试。
- 回读内容不一致时报告“已创建，校验未通过”及 `media_id`，不声称成功。本 skill 不实现覆盖、删除、发表或群发。
- 回执防重限于同一任务目录。继续同一篇上传任务时复用原目录；用户明确要求新增另一份草稿才新建目录。

交付时给出标题、目标 AppID/用户提供的账号名、草稿 `media_id`、校验结果，以及 [微信公众平台](https://mp.weixin.qq.com/) 的草稿箱入口。不要编造公开文章链接。实际手机端样式仍可在微信后台预览。

接口参数、当前限制和故障定位见 [references/api.md](references/api.md)。
