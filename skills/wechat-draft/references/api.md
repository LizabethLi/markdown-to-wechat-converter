# 官方 API 与实现范围

核对日期：2026-12-02。使用新版公众号文档；实际账号权限以开发者平台为准。脚本仅处理单篇 `article_type=news`，不实现图集、商品、发布或群发。

| 用途 | 接口 | 官方说明 |
| --- | --- | --- |
| 鉴权 | POST `/cgi-bin/stable_token`，`force_refresh=false` | [稳定版 token](https://developers.weixin.qq.com/doc/subscription/api/base/api_getstableaccesstoken.html) |
| 连接检查 | GET `/cgi-bin/draft/count` | [草稿总数](https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_draft_count.html) |
| 正文图片 | POST `/cgi-bin/media/uploadimg`，multipart `media` | [上传正文图片](https://developers.weixin.qq.com/doc/subscription/api/material/permanent/api_uploadimage.html) |
| 封面 | POST `/cgi-bin/material/add_material?type=image` | [永久素材](https://developers.weixin.qq.com/doc/subscription/api/material/permanent/api_addmaterial.html) |
| 草稿 | POST `/cgi-bin/draft/add` | [新增草稿](https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_draft_add.html) |
| 回读 | POST `/cgi-bin/draft/get`，`media_id` | [草稿详情](https://developers.weixin.qq.com/doc/subscription/api/draftbox/draftmanage/api_getdraft.html) |

请求域名固定为 `https://api.weixin.qq.com`。Token 仅保留在进程内存，每次运行使用稳定版普通模式获取，不强制刷新、不使用普通 token 接口干扰既有系统。禁止输出携带 token 的 URL 或原始凭证响应。

新建图文需标题、HTML content、永久封面 `thumb_media_id`。标题最多 32 字、作者最多 16 字、摘要最多 120 字；正文需少于 2 万字符且小于 1 MB，正文图 URL 必须经图片上传接口获取。脚本在替换最终图片 URL 后再次校验长度，不截断文章。正文图片仅 JPG/PNG、小于 1 MB；永久封面图片最多 10 MB，支持 BMP/PNG/JPEG/GIF。实际图片尺寸与排版仍需微信预览确认。

`draft/add` 返回 `media_id` 后，应回读验证；网络中断不能推断请求失败。脚本不自动重试 API 写入。在提交前落盘 pending 状态，在拿到 ID 后立即落盘；如果进程中断而无法确定结果，停止创建并核查后台。

2026-12-02 的真实上传中，`draft/get` 将正文图片保存为 `data-src`，并把微信 CDN 的 HTTP `/0` 地址改为 HTTPS `/640`；回读器仅对同一 CDN、同一素材路径的这些已观察到的变化归一化，仍逐张比较图片顺序、数量与素材身份。标题、正文文字不因该处理放宽。

该次回读的 `thumb_media_id` 为空，`thumb_url` 指向微信自动裁剪的 JPEG 封面。此时不能仅凭有 URL 就通过校验：读取任务中原封面，下载并查看返回的封面，确认是正确图片及裁剪后，在原 `receipt.json` 加入 `cover_verification`，保留其余字段。记录字段为 `method: "visual"`、`requested_media_id`（提交时的封面 ID）、`thumb_url`（本次返回值）、`local_cover_sha256`、`readback_sha256`；建议同时保留下载图片及检查说明。重新执行同一任务的 `push` 只回读，不重建。返回了非空但不同的封面 ID、URL 变更或没有实际查看封面时，不能填写通过记录。

| 错误 | 处理 |
| --- | --- |
| `40164` / `61004` | 核对 API IP 白名单和实际公网出口 |
| `40013` / `40125` | 检查 AppID 与 AppSecret 是否属于同一账号且仍有效 |
| `40001` / `40014` / `42001` | Token 无效或过期；停止本次调用，下一次执行重新获取稳定 token |
| `40243` | AppSecret 已冻结，按平台提示解冻 |
| `48001` | 当前账号没有该 API 权限；查看接口权限，不以循环重试解决 |
| `89503` | 等管理员确认风险调用 |
| `45009` / `45011` | 超出额度/频率，停止并等待；不自动清零额度 |
| `40007` | 素材 ID 无效或不属于目标账号 |

更多配置及限制见[服务端 API 调用说明](https://developers.weixin.qq.com/doc/subscription/guide/dev/api/)。
