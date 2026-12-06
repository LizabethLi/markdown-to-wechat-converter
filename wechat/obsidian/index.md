<!-- Generated from https://lizabethli.github.io/markdown-to-wechat-converter/wechat/obsidian/; edit the public HTML and run scripts/build-discovery.py. -->

Obsidian → 微信公众号

# 把 Obsidian Markdown 完整转成公众号排版

粘贴笔记正文，按文件名补齐本地附件，在预览中检查公式、Mermaid、代码和图片，再一次复制到微信公众号编辑器。

[打开微信转换器](https://lizabethli.github.io/markdown-to-wechat-converter/?channel=wechat)[查看操作步骤](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/obsidian/#workflow)

Obsidian note.md

```
# 技术笔记

![[Pasted image 20261206.png]]

公式：$E=mc^2$

```mermaid
graph LR
A --> B
```
```

## 为什么直接复制 Obsidian 笔记容易丢格式

Obsidian 笔记里的本地附件通常只是文件引用，公式、Mermaid 和代码也需要先渲染。直接复制源码到公众号编辑器，附件和复杂内容不会自动变成可发布的富文本。

### 识别本地附件引用

支持识别 `![[Pasted image.png]]` 和标准 Markdown 图片引用，再由你选择同名文件补齐图片本体。

### 渲染公式与图表

LaTeX 公式和 Mermaid 图表先在浏览器中渲染，再进入适合微信公众号的复制结果。

### 保留文章结构

标题、列表、引用、表格和代码高亮会按微信渠道的排版方式生成，发布前仍可在预览中检查。

## 从 Obsidian 到微信公众号的四步流程

1

### 复制 Markdown 源文

在 Obsidian 中切换到源码或复制 Markdown 内容，保留附件引用、公式和 Mermaid 代码块。

2

### 选择缺失图片

转换器发现本地附件引用后，选择或拖入对应图片；文件名匹配后会在原位置恢复预览。

3

### 检查微信预览

确认标题层级、图片、公式、流程图、代码和主题色均符合预期。

4

### 复制并最终校对

点击“复制样式”，粘贴到微信公众号编辑器，再检查图片加载、段落间距和平台最终效果。

## 哪些 Obsidian 内容可以处理

工具面向常见 Markdown 发布场景，不会读取整个 Vault，也不会自动上传笔记。

### 附件与 Pasted image

可处理 Obsidian wiki 图片引用、相对路径图片和粘贴产生的 Pasted image 文件名。

### 数学与技术内容

支持行内及块级 LaTeX、Mermaid 图表、围栏代码块、表格和任务列表等常见内容。

### 本地优先

中文原稿排版不需要账号或 API Key；正文和本地图片在当前浏览器页面中处理。

## 使用前需要知道

- 复制 Markdown 不会同时复制 Obsidian Vault 中的图片文件，需要手动选择同名附件。

- Obsidian 插件产生的专有语法不一定能转换，应在预览中逐项检查。

- 微信公众号编辑器可能再次调整部分样式，正式发布前必须在平台内校对。

- 转换器不会替你登录或发布到微信公众号。

## 常见问题

### 可以直接读取整个 Obsidian Vault 吗？

不可以。工具只处理你粘贴的 Markdown 和主动选择的图片文件，不会扫描或上传整个 Vault。

### 为什么 Pasted image 只显示文件名？

Markdown 里保存的是附件引用，不包含图片本体。选择或拖入同名图片后，转换器会在对应位置恢复预览。

### Obsidian 的 LaTeX 公式能复制到公众号吗？

常见行内和块级 LaTeX 会先通过 MathJax 渲染，再作为视觉内容进入微信复制结果；发布前应检查复杂公式。

### Mermaid 流程图会保留源码吗？

Mermaid 代码块会先渲染成图表，复制结果使用渲染后的视觉内容，而不是把 Mermaid 源码直接粘贴到公众号。

### 需要配置 OpenRouter API Key 吗？

不需要。中文 Markdown 的本地排版、图片处理和复制无需 API Key；只有可选的翻译或 AI 生成功能需要用户自己的配置。

### 文章和图片会上传到服务器吗？

普通排版在当前浏览器页面中完成。工具不会自动上传正文或本地图片，也不会代替用户发布文章。

## 整理下一篇 Obsidian 笔记

无需导出 HTML，也无需登录微信公众号。

[打开微信转换器](https://lizabethli.github.io/markdown-to-wechat-converter/?channel=wechat)
