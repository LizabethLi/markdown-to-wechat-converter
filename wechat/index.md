<!-- Generated from https://lizabethli.github.io/markdown-to-wechat-converter/wechat/; edit the public HTML and run scripts/build-discovery.py. -->

微信公众号排版

# 把 Markdown 完整复制到微信公众号

保留标题、图片、LaTeX 公式、Mermaid 流程图和代码高亮，在预览中确认效果后一次复制。

[立即转换 Markdown](https://lizabethli.github.io/markdown-to-wechat-converter/?channel=wechat)[查看使用步骤](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/#how-it-works)

article.md

```
# 技术文章

公式：$E=mc^2$

Mermaid：A --> B

![示意图](image.png)
```

## 为技术内容保留真正重要的格式

普通粘贴经常丢掉公式、流程图和代码样式。转换器会先渲染，再生成适合公众号编辑器的富文本。

### 图片一起复制

支持粘贴、拖入或选择本地图片，编辑区保持短引用，复制时再写入图片本体。

### 公式与 Mermaid

MathJax 公式和 Mermaid 图表会渲染为可复制的视觉内容，而不是源码字符。

### 模板与代码高亮

选择排版模板和主题色，代码块使用适合公众号的内联高亮样式。

## 三步完成发布排版

1

### 粘贴 Markdown

从 Obsidian 或编辑器粘贴正文；缺失的本地图片按提示选择同名文件。

2

### 检查微信预览

调整模板和主题色，确认图片、公式、图表和代码块均正常显示。

3

### 复制样式

点击“复制样式”，再粘贴到微信公众号编辑器并做最后校对。

## 从 Obsidian 发布到微信公众号

如果原稿来自 Obsidian，可以按附件文件名补齐 Pasted image、本地图片、公式和 Mermaid，再复制为公众号富文本。

[查看 Obsidian Markdown 转微信公众号完整指南](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/obsidian/)

## 把 Markdown 公式与 Mermaid 放进公众号

技术文章里的 LaTeX 公式和 Mermaid 源码不能直接粘贴到公众号。先在浏览器中渲染并检查，再复制视觉结果。

[查看 Markdown 公式与 Mermaid 转微信公众号指南](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/math-mermaid/)

## 使用前需要知道

- Obsidian 的本地附件引用不会携带图片文件，需要选择或拖入同名文件。

- 部分远程图片禁止跨域读取时，工具会保留地址并提示。

- 发布前仍应在公众号编辑器中检查最终样式和图片加载状态。

## 常见问题

### 可以复制本地图片吗？

可以。直接粘贴、拖入或添加图片。图片只保存在当前浏览器页面，不会上传到服务器。

### 为什么 Obsidian 的 Pasted image 没显示？

复制 Markdown 时只带来了附件名。选择对应本地图片后，预览和复制会使用图片本体。

### 公式和 Mermaid 会变成源码吗？

在微信渠道中它们会先渲染，再作为可复制视觉内容写入富文本。

### 如何把 Markdown 转成微信公众号排版？

在 Markdown Publishing Toolkit 中选择 WeChat，粘贴 Markdown 并补齐本地图片，检查模板预览后点击“复制样式”，再粘贴到公众号编辑器。

### 不配置 API Key 可以使用微信排版吗？

可以。中文原稿的微信排版、图片处理和复制在浏览器中完成，不需要 AI API Key；英文翻译等可选功能需要自己的 OpenRouter 配置。

## 开始整理下一篇公众号文章

无需上传正文，也无需登录微信公众号。

[打开微信转换器](https://lizabethli.github.io/markdown-to-wechat-converter/?channel=wechat)
