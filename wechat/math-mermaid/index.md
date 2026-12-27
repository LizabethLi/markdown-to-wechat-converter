<!-- Generated from https://lizabethli.github.io/markdown-to-wechat-converter/wechat/math-mermaid/; edit the public HTML and run scripts/build-discovery.py. -->

技术 Markdown → 微信公众号

# 把 Markdown 公式与 Mermaid 完整放进公众号

让 LaTeX 公式和 Mermaid 流程图先在浏览器中渲染，再连同代码、表格与文章结构复制到微信公众号编辑器。

[打开微信转换器](https://lizabethli.github.io/markdown-to-wechat-converter/?channel=wechat)[查看操作步骤](https://lizabethli.github.io/markdown-to-wechat-converter/wechat/math-mermaid/#workflow)

technical-article.md

```
块公式：
$$E = mc^2$$

```mermaid
graph LR
Markdown --> 预览 --> 微信
```
```

## 为什么公式和 Mermaid 不能直接粘贴

微信公众号编辑器不会把 Markdown 源码自动转换成数学公式或流程图。直接粘贴时，美元符号、反斜杠和 Mermaid 代码块可能仍以文本出现。

### LaTeX 先渲染

常见行内和块级公式通过 MathJax 转成视觉内容，再进入微信复制结果。

### Mermaid 先成图

流程图、时序图等 Mermaid 代码块先生成图表，避免把源码直接带进公众号。

### 同页检查其他格式

在预览里一起检查标题、表格、代码高亮、图片和主题样式，减少平台内返工。

## 从技术 Markdown 到微信公众号的四步

1

### 粘贴完整 Markdown

保留公式定界符、Mermaid 围栏代码块、标题和正文结构。

2

### 选择 WeChat 渠道

转换器会加载公式与图表渲染依赖，并生成适合微信渠道的预览。

3

### 逐项检查预览

确认复杂公式、流程图节点、连线文字和代码块没有截断或溢出。

4

### 复制并在平台校对

点击“复制样式”，粘贴到公众号编辑器，再检查移动端宽度与最终样式。

## 适合哪些技术文章

这条流程适合需要同时保留数学表达、系统图和代码说明的文章。

### 研究与算法说明

处理常见行内公式、块级公式和带上下标的数学表达。

### 系统与流程说明

把 Mermaid 流程图、时序图和其他受支持图表放进同一篇预览。

### 工程教程

公式、图表、表格和代码块可以在复制前一起检查，但复杂内容仍需最终校对。

## 使用前需要知道

- 渲染结果取决于有效的 LaTeX 与 Mermaid 语法；源代码有误时应先修正。

- 复杂或超宽图表在手机屏幕上可能难以阅读，应在公众号预览中检查。

- 转换器生成可复制的视觉结果，不会替你登录或发布到微信公众号。

- 正式发布前仍应在公众号编辑器和移动端预览中完成最终校对。

## 常见问题

### Markdown 公式会以源码粘贴到公众号吗？

在微信渠道预览中，常见 LaTeX 公式会先通过 MathJax 渲染，再作为视觉内容进入复制结果；应在发布前检查复杂公式。

### 支持行内公式和块级公式吗？

支持常见的行内和块级 LaTeX 写法。语法错误或非常复杂的宏可能无法按预期渲染，需要在预览中逐项确认。

### Mermaid 会保留为可编辑源码吗？

不会。Mermaid 代码块会先渲染为图表，复制结果使用渲染后的视觉内容，而不是把 Mermaid 源码直接粘贴到公众号。

### 超宽流程图在手机上怎么办？

应减少节点文字、拆分图表或调整方向，并在微信公众号移动端预览中确认可读性后再发布。

### 使用公式和 Mermaid 需要 API Key 吗？

不需要。Markdown 排版、公式与 Mermaid 渲染在浏览器页面中完成；只有可选的翻译或 AI 生成功能需要用户自己的 OpenRouter 配置。

### 文章内容会自动上传或发布吗？

不会。工具在当前浏览器页面中处理你粘贴的内容，由你复制、校对并发布到微信公众号。

## 开始整理技术 Markdown

先检查公式和图表，再复制到微信公众号。

[打开微信转换器](https://lizabethli.github.io/markdown-to-wechat-converter/?channel=wechat)
