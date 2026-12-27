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

## Experiment 002 — GitHub discovery surface

- **Start date:** 2026-12-20 (Asia/Shanghai)
- **First evaluation:** 2026-12-27. In the first complete seven days after deployment, production GA4 recorded 12 sessions, 8 engaged sessions, and 8 active users, versus 27 sessions, 9 engaged sessions, and 24 active users in the preceding seven days. `github.com / referral` moved from 1 engaged session to 0; product-funnel users moved from 4 to 5 for `markdown_entered`, 4 to 5 for `preview_generated`, and 3 to 4 for `copy_success`. GitHub repository traffic for the comparable available daily series was 4 views/4 unique visitors and 70 clones/42 unique cloners from 2026-12-20 through 2026-12-25, versus 12 views/11 unique visitors and 26 clones/24 unique cloners from 2026-12-14 through 2026-12-19. The GitHub-referral hypothesis is not supported after one week; clone direction is positive but cannot be attributed to the README change. No rollback condition is present, so keep the truthful README and continue the stated four-week observation. No Search Console data.
- **Status:** deployed; first evaluation data-insufficient
- **Deployment:** PR [#26](https://github.com/LizabethLi/markdown-to-wechat-converter/pull/26), merge commit `5d7973e3b8556780c38ca07142ade51d44ed0abc`; repository README and public links were verified after merge on 2026-12-20.
- **Hypothesis:** A descriptive GitHub title, bilingual first paragraph, and explicit links for high-intent publishing tasks will improve repository search relevance and qualified referral traffic without changing the product or interfering with the on-site landing-page experiment.
- **Evidence before change:** The GitHub repository description was empty, its only topic was `research-ai-plus`, and the homepage URL was already correct. Production GA4 recorded one engaged `github.com / referral` session in the 28 days ending 2026-12-19.
- **Change:** Clarify the README title and opening in Chinese and English, name the four publishing destinations and preserved content types, and add the existing Obsidian-to-WeChat guide to the public guide list. Do not change the product homepage, application JavaScript, styles, formatters, editor behavior, or publishing output.
- **Blocked metadata change:** The authenticated GitHub identity has repository Write access but not repository administration access. Attempts to update the repository description and topics returned HTTP 404, so those settings remain unchanged and are not part of this experiment.
- **Primary measures:** `github.com / referral` sessions, engaged sessions, and downstream `markdown_entered`, `preview_generated`, and `copy_success` users in the first complete seven days after deployment.
- **Secondary measures:** GitHub repository views or clones when accessible, plus organic/AI traffic landing on the linked channel guides.
- **Success signal:** More qualified GitHub referrals or guide discovery without a fall in engagement quality; because the baseline is one session, evaluate absolute counts and extend observation to four weeks before claiming impact.
- **Rollback conditions:** Misleading capability claims, broken guide links, repository rendering problems, or lower-quality traffic sustained across the four-week window.
- **Excluded from attribution:** Traffic before deployment, localhost traffic, direct traffic without campaign attribution, and changes caused by unrelated product releases.

## Experiment 003 — Markdown math and Mermaid to WeChat intent page

- **Start date:** 2026-12-27 (Asia/Shanghai)
- **First evaluation:** 2027-01-03
- **Status:** deployed
- **Deployment:** PR [#28](https://github.com/LizabethLi/markdown-to-wechat-converter/pull/28), merge commit `05cf66feb60d8342d06b3d5d3bee2290be749591`; GitHub Pages reported `built` for that exact commit on 2026-12-27. Public HTML, canonical/FAQ/Breadcrumb structured data, Markdown alternate, sitemap, `llms.txt`, and `llms-full.txt` were verified after deployment.
- **Hypothesis:** A substantive page for the specific task “Markdown formulas and Mermaid to WeChat” will turn the existing `/wechat/` discovery signal into more qualified organic or AI-assisted landings without changing the converter experience.
- **Evidence before change:** In the complete production-only seven days ending 2026-12-26, `/wechat` received 3 sessions, 3 active users, 3 new users, and 2 engaged sessions, versus 1 session, 1 active user, 0 new users, and 1 engaged session in the preceding seven days. Organic Search moved from 1 session to 5 sessions, with 4 engaged sessions in the latest window. The new `/wechat/math-mermaid/` URL did not exist, so its absolute baseline is zero. No Search Console data; no claims are made about indexing, queries, rankings, impressions, or clicks.
- **Change:** Add `/wechat/math-mermaid/` as one standalone, factual guide with canonical and Open Graph metadata, visible instructions, FAQ and Breadcrumb structured data, a generated Markdown alternate, sitemap and `llms.txt` coverage, and one contextual link from `/wechat/`. Do not change `/`, application JavaScript, styles, formatters, editor behavior, publishing output, or core call functions.
- **Primary measures:** Production-host sessions, new users, and engaged sessions landing on `/wechat/math-mermaid/`; Organic Search and `ai-assistant` sources for that landing page; unique users reaching `markdown_entered`, `preview_generated`, and `copy_success` after landing there.
- **Secondary measures:** `/wechat/` landing quality and public health of the HTML, Markdown alternate, sitemap, `llms.txt`, and `llms-full.txt` resources.
- **Success signal:** At least one qualified organic or AI-assisted landing on the new page with engagement or a downstream product event, while the existing `/wechat/` page and converter remain healthy. Treat the first week as directional and review four weeks before claiming causal impact.
- **Rollback conditions:** Broken public resources, invalid structured data, unsupported capability claims, irrelevant traffic sustained across the four-week window, or any converter regression.
- **Excluded from attribution:** Traffic before the deployment timestamp, localhost or non-production hosts, direct traffic without campaign attribution, and unrelated product releases.

## Experiment 004 — IndexNow active discovery

- **Start date:** 2026-12-28 (Asia/Shanghai)
- **First evaluation:** 2027-01-04
- **Status:** deployed; first submission accepted
- **Deployment:** PR [#30](https://github.com/LizabethLi/markdown-to-wechat-converter/pull/30), merge commit `9540371d81f188e3c0443a4cf6c835a8b87b06fe`; GitHub Pages reported `built` for that exact commit. The public key, sitemap, Obsidian guide, and math/Mermaid guide returned HTTP 200, and the IndexNow endpoint accepted all eight canonical URLs with HTTP 202 on 2026-12-28.
- **Hypothesis:** Publishing a project-scoped IndexNow verification key and submitting every canonical sitemap URL will shorten discovery time for new and updated guides on Bing and other participating engines without changing visible product behavior.
- **Evidence before change:** A live exact-phrase search for the Obsidian-to-WeChat topic returned the project homepage but not the dedicated `/wechat/obsidian/` guide; a broader WeChat query returned the homepage and Substack guide. The site had no IndexNow key or submission tool. No Search Console data, so no claims are made about Google indexing, queries, rankings, impressions, or clicks.
- **Change:** Add one public IndexNow key file scoped to `/markdown-to-wechat-converter/`, add a deterministic script that parses canonical URLs from `sitemap.xml`, validates that every URL remains inside the project prefix, and submits the batch to the public IndexNow endpoint. Add a regression test for the key, scope, key location, and full URL set. Do not change `/`, application JavaScript, styles, formatters, editor behavior, publishing output, or core call functions.
- **Primary measures:** Successful IndexNow API acceptance; Bing organic sessions and engaged sessions landing on `/wechat/obsidian/` or `/wechat/math-mermaid/`; appearance of those exact canonical URLs in independent search checks.
- **Secondary measures:** Organic sessions and downstream `markdown_entered`, `preview_generated`, and `copy_success` users across the submitted canonical pages.
- **Success signal:** At least one dedicated guide becomes independently discoverable or receives a qualified Bing-organic landing within four weeks, with no crawl or canonical regressions. API acceptance confirms submission, not indexing or ranking.
- **Rollback conditions:** Key verification failure, out-of-scope URL submission, malformed sitemap parsing, search-engine rejection caused by the integration, or any public resource regression.
- **Excluded from attribution:** Google results, direct traffic, localhost or non-production hosts, unrelated releases, and traffic before the first accepted submission.
