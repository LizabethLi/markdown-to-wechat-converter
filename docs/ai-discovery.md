# AI 搜索可发现性

这项改动增强产品的公开说明和可抓取性，不保证收录、推荐或排名。网站仍是静态网页，不需要运行时后端或模型调用来生成介绍内容。

## 页面与资料

- `/about/`：产品事实、维护者、费用、隐私、功能边界、中英文摘要和常见问题。
- `/wechat/`、`/substack/`、`/linkedin/`、`/x-article-thread/`：各渠道的独立说明、步骤与问答。
- 每个页面都有可发现的 `index.md` 替代版本，`llms.txt` 提供索引，`llms-full.txt` 合并公开说明。
- JSON-LD 描述软件、网站、维护者、面包屑和真实可见的 FAQ。没有添加评分、推荐关系或不存在的搜索功能。
- `.nojekyll` 保持 GitHub Pages 静态文件原样发布，避免 Markdown 资料被站点生成器转换或覆盖 HTML。

`llms.txt` 是补充资料格式，不是搜索引擎的收录开关。FAQ 标记用于描述页面内容，不承诺 Google FAQ 富结果或 AI 引用。

## 编辑与验证

先编辑 HTML 中用户能看到的正文和问答，再生成配套文件：

```sh
python3 scripts/build-discovery.py
python3 scripts/build-discovery.py --check
node --test tests/*.test.js
```

脚本从 HTML 提取 FAQ 和 Markdown，避免多个手写版本相互矛盾。产品内容确实发生变化时，更新脚本的 `LASTMOD` 对应日期；不要为每次构建自动刷日期。价格、隐私、维护者和能力变化也要更新首页的 SoftwareApplication 数据及产品说明页。

`tests/browser-discovery-integration.html` 验证实际浏览器解析出的 FAQ 与 JSON-LD 一致、静态资源可访问、页面之间可发现。已有 `tests/browser-seo-integration.html` 验证渠道入口与元数据。

## GitHub Pages 的 robots.txt 位置

当前公开地址是 `https://lizabethli.github.io/markdown-to-wechat-converter/`。爬虫读取的是 **`https://lizabethli.github.io/robots.txt`**，不是项目子目录中的 robots.txt。

2026-12-01 读取根目录 robots.txt 返回 HTTP 404；此时没有该文件施加的抓取限制。项目中的 allow-all 文件保留为独立域名或根目录部署的模板；没有改变训练爬虫政策。

如果维护域名根站点，可以把下面一行合并到其 robots.txt，保留其他项目已有的规则：

```text
Sitemap: https://lizabethli.github.io/markdown-to-wechat-converter/sitemap.xml
```

也可以直接在已验证的 Google Search Console / Bing Webmaster Tools 站点中提交这个 sitemap。

## 发布验收

代码在本地完成不等于已经上线。部署后检查：

1. 首页、五个说明页和 sitemap 返回 HTTP 200，canonical 指向公开地址。
2. `llms.txt`、`llms-full.txt` 和六份 `index.md` 返回原始文本，内容与可见页面一致。
3. 域名根目录 robots.txt 没有阻止 Googlebot、Bingbot、OAI-SearchBot、PerplexityBot 访问本项目；404 本身不代表禁止抓取。
4. 在站长平台提交 sitemap，并检查新 `/about/` 页的抓取与索引情况。站长平台提交需要相应账号权限，代码变更不会自动完成提交。

## 观测效果

现有 GA4 增加 `ai_referral` 事件，自动加载于转换器和五个说明页，只发送：

- `ai_source`：固定枚举 chatgpt / perplexity / claude / gemini / copilot。
- `entry_signal`：referrer 或 utm。
- `landing_page`：固定枚举 converter / about / wechat / substack / linkedin / x。

事件不发送原始来源 URL、查询字符串、文章、图片或密钥。相同页面只记录一次，站内跳转不再次归因为 AI 引流。GA4 可按三个事件参数创建自定义维度并与 `copy_success` 等产品事件一起分析。

这只能观测带可识别来源的点击，不是 AI 曝光、引用次数或访客去重统计。来源被隐藏时会漏记；UTM 可人为填写。Google / Bing 普通搜索流量不会被误算为 AI 流量。

发布前后可固定一组中英文问题（例如“Markdown 如何带公式复制到公众号”“Markdown formatter for Substack with Mermaid”），人工记录日期、搜索产品、问法、引用 URL 和结果；不要把偶然的一次推荐当作稳定排名。

## 官方依据

- [Google：AI features and your website](https://developers.google.com/search/docs/appearance/ai-features)：重视可抓取的文字、内部链接、用户体验和与正文一致的结构化数据；不要求专用 AI 文件。
- [Google：robots.txt 的位置和规则](https://developers.google.com/crawling/docs/robots-txt/create-robots-txt)：规则文件位于 host 根目录。
- [OpenAI crawlers](https://developers.openai.com/api/docs/bots)：OAI-SearchBot 用于搜索发现，GPTBot 是独立的训练爬虫。
- [Perplexity crawlers](https://docs.perplexity.ai/docs/resources/perplexity-crawlers)：PerplexityBot 用于搜索结果发现。
- [Schema.org FAQPage](https://schema.org/FAQPage)：FAQ 的语义描述。
- [llms.txt proposal](https://llmstxt.org/)：面向模型的文本索引提案。
