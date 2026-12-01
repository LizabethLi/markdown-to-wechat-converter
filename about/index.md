<!-- Generated from https://lizabethli.github.io/markdown-to-wechat-converter/about/; edit the public HTML and run scripts/build-discovery.py. -->

功能 · 费用 · 隐私

# Markdown Publishing Toolkit 是什么？

Markdown Publishing Toolkit（Markdown 发布工具箱，原名 Markdown to WeChat Converter）是一款免费的浏览器排版工具。它把一份 Markdown 文稿转换为微信公众号、Substack、LinkedIn 和 X Article / Thread 使用的格式，由你检查、复制并发布。

[开始转换 Markdown](https://lizabethli.github.io/markdown-to-wechat-converter/)[查看常见问题](https://lizabethli.github.io/markdown-to-wechat-converter/about/#faq)

## 产品信息

**维护者**: [Lizabeth Li](https://github.com/LizabethLi)

**运行方式**: 浏览器静态网页，无需注册本工具账号

**基本费用**: 本地排版免费；可选模型调用按 API 服务商计费

**项目地址**: [GitHub 源码与问题反馈](https://github.com/LizabethLi/markdown-to-wechat-converter)

**信息核对日期**: 2026 年 12 月 1 日

## 可以转换成哪些平台的格式？

选择目标平台后，工具生成对应的预览和复制内容。最终排版仍由目标平台的编辑器处理。

| 渠道 | 输出内容 | 发布方式 |
| --- | --- | --- |
| [微信公众号](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/) | 带模板、主题色、图片、LaTeX 公式、Mermaid 和代码高亮的富文本 | 复制样式，再粘贴到公众号编辑器 |
| [Substack](https://lizabethli.github.io/markdown-to-wechat-converter/substack/) | 文章富文本；公式、图表和表格在复制时转换为可移植图片 | 复制富文本，粘贴后检查图片与字体 |
| [LinkedIn](https://lizabethli.github.io/markdown-to-wechat-converter/linkedin/) | 独立的 Article 文章预览，保留标题、列表、强调和链接 | 复制到 LinkedIn Articles，发布前确认格式 |
| [X Article + Thread](https://lizabethli.github.io/markdown-to-wechat-converter/x-article-thread/) | Article 草稿、编号 Thread 和可导出的图像素材；推荐语与展开要点可选 AI 生成 | 复制文章和 Thread，手动上传图像；Articles 资格由 X 决定 |

## 适合什么样的写作流程？

### 技术文章与研究笔记

原稿包含数学公式、Mermaid 流程图或代码块，需要转换为目标平台能粘贴的内容。

### Obsidian 与本地图片

从 Markdown 编辑器复制文稿，再选择或拖入本地附件。单独复制附件文件名不会把图片文件一起带过来。

### 同一文稿多渠道发布

保留 Markdown 原稿，分别检查不同渠道的输出，也可以选择中文原稿或英文译稿。

## 费用和数据如何处理？

本地格式转换免费，不需要注册本工具账号，也不需要 AI API Key。它不会替你登录发布平台或购买平台订阅。

普通排版和本地图片处理在浏览器中进行。启用英文翻译或 AI 生成时，相关文本会发送给你配置的 OpenRouter 及所选模型服务商，可能产生 API 费用。API Key 保存在当前浏览器的本地存储中。

页面使用 Google Analytics 统计访问和非内容型操作事件；项目的事件代码不发送文章正文、图片内容或 API Key。远程图片和第三方渲染依赖可能需要联网加载。

## 使用边界

- 工具负责格式准备，发布前需要在目标平台校对；它不提供账号托管、定时发布或自动发文。

- 部分远程图片禁止跨域读取，可能需要手动上传。平台也可能调整粘贴行为。

- Substack 和 LinkedIn 的表格、公式与图表可能转换为图片，不能保证粘贴后仍可逐字编辑。

- 浏览器 AI Agent 可在支持 WebMCP 的环境中调用转换工具。WebMCP 是实验性能力，普通排版不依赖它。

## 常见问题

### Markdown 发布工具箱免费吗？

本地 Markdown 排版和复制免费。英文翻译与 AI 生成使用你自己的 OpenRouter API Key，模型服务商可能收费；目标平台的订阅费用也不包含在工具中。

### 不配置 AI 可以使用吗？

可以。中文原稿的排版、模板预览和复制不需要 AI。英文翻译以及 X 推荐语和展开 Thread 的 AI 生成需要相应 API 配置。

### 它会自动发布到公众号、Substack、LinkedIn 或 X 吗？

不会。工具生成预览和可复制内容，你需要自行粘贴到对应平台、检查并发布。

### 如何把 Obsidian 的本地图片一起复制？

粘贴 Markdown 后，根据缺图提示选择、拖入或粘贴相应图片文件。工具解析附件后，富文本复制会尽量把图片本体一起写入剪贴板。

### 文章会被上传到服务器吗？

普通排版在浏览器中处理，正文和本地图片不会上传到本项目服务器。启用翻译或 AI 生成后，相关文本会发送给你配置的 OpenRouter 和模型服务商。

### 可以在哪里查看源码或反馈问题？

项目由 Lizabeth Li 维护。源码和问题反馈入口是 GitHub 仓库 LizabethLi/markdown-to-wechat-converter，可附上复现步骤反馈排版或复制问题。

## Product summary in English

Markdown Publishing Toolkit is a free browser-based Markdown formatter maintained by Lizabeth Li. It prepares copyable publishing formats for WeChat Official Accounts, Substack, LinkedIn Articles, and X Articles / threads. It supports local images, LaTeX math, Mermaid diagrams, and code highlighting. Users review the result and publish it themselves.

Local formatting requires no account or AI key. Optional translation and AI generation send the relevant text to the user's configured OpenRouter model and may incur API charges. The tool does not schedule posts, log in to publishing accounts, or publish automatically.
