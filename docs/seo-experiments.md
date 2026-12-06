# SEO/AEO weekly experiments

The product interface, formatter behavior, publishing output, and core call functions are outside the scope of these experiments. Each experiment must be independently reversible and must pass the complete regression suite before deployment.

## Experiment 001 — Obsidian to WeChat search intent

- **Start date:** 2026-12-06 (Asia/Shanghai)
- **First evaluation:** 2026-12-13
- **Status:** deployed
- **Deployment:** PR [#22](https://github.com/LizabethLi/markdown-to-wechat-converter/pull/22), merge commit `9d4ca549b5db23c91dee918c544a945aaa0c0924`; GitHub Pages built from that commit and the public resources were verified on 2026-12-06.
- **Hypothesis:** A substantive, crawlable guide for the specific “Obsidian Markdown to WeChat” task will expand relevant search and AI-answer coverage around the already successful WeChat landing page, without changing the converter experience.
- **Evidence before change:** In the production-only 30-day GA4 baseline, `/wechat/` received 14 sessions with a 57.1% engagement rate. Bing produced 12 sessions and was the largest identifiable acquisition source. The new `/wechat/obsidian/` URL did not exist, so its baseline is zero.
- **Change:** Add `/wechat/obsidian/` as a standalone guide with canonical metadata, visible factual instructions, FAQ structured data, Markdown alternate, internal linking, sitemap entry, `llms.txt` entry, and complete-reference inclusion. Add one contextual link from `/wechat/`; do not change `/`, application JavaScript, styles, formatters, editor behavior, or publishing output.
- **Primary measures:** Search/AI sessions landing on `/wechat/obsidian/`; engaged sessions and engagement rate for that landing page; index availability and sitemap discovery.
- **Secondary measures:** Organic and AI-referral sessions to `/wechat/`; production hostname only. Because the site is low-volume, results are directional after one week and should also be reviewed over four weeks.
- **Success signal:** The new URL is indexed or begins receiving relevant search/AI discovery traffic without reducing `/wechat/` engagement or causing product regressions.
- **Rollback conditions:** Broken public resources, incorrect or unsupported product claims, duplicate canonical/indexing problems, product regression, or sustained evidence that the page attracts irrelevant traffic.
- **Excluded from attribution:** Traffic before deployment, localhost traffic, and direct traffic without campaign attribution.
