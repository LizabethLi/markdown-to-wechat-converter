---
title: 从本地文章到公众号草稿
author: Liz
cover: ../../../assets/examples/research-harness.png
template: wechat-research
theme: blue
---

# 从本地文章到公众号草稿

[lead] 原稿留在自己的目录里，写完后生成预览，再把选定版本放进公众号草稿箱。

## 同一份文章，完成三个步骤

先在本地写 Markdown，再用熟悉的模板排版。**预览使用的正文，就是交给草稿上传器的正文。**

1. 写作：正文、封面和附件放在本地。
2. 预览：检查标题、段落、图片与代码。
3. 草稿：上传后回读检查，再到微信后台预览。

> 改稿时保留原文件，重新生成一个版本，便于比较。

![示例配图](../../../assets/examples/research-harness.png)

*图：仓库已有的示例配图，用于检查本地图片导出。*

## 公式和图表也能跟着文章走

行内公式 $E=mc^2$ 与独立公式都可以保留在文章中：

$$
P(A\mid B)=\frac{P(B\mid A)P(A)}{P(B)}
$$

```mermaid
flowchart LR
    A[本地 Markdown] --> B[渲染预览]
    B --> C[公众号草稿箱]
```

## 代码与表格

```python
def prepare_article(title):
    return {
        "title": title,
        "status": "ready"
    }
```

| 文件 | 用途 |
| --- | --- |
| article.md | 本地原稿 |
| preview.html | 浏览器预览 |
| manifest.json | 导出信息与文件校验 |

发布前可以到[微信公众平台](https://mp.weixin.qq.com/)查看草稿。
