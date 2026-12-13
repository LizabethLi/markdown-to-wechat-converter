# 首次配置

根据 2026-12-02 读取的[微信官方迁移说明](https://developers.weixin.qq.com/doc/subscription/guide/dev/migration.html)整理。管理入口可能调整，以当前平台和具体账号权限为准。

1. 用公众号**管理员微信**扫码登录 [微信开发者平台](https://developers.weixin.qq.com/platform/)。进入「我的业务 → 公众号 → 目标账号」。服务号在单独的「服务号」入口。运营者身份不等于开发者权限；看不到账号时请管理员添加开发者，参见[官方绑定说明](https://developers.weixin.qq.com/doc/oplatform/developers/product/subscription_service/apply.html)。
2. 在「基础信息」复制 AppID；在「基础信息 → 开发密钥」首次启用 AppSecret，按平台提示完成验证。平台不会保存并再次显示密钥原值，生成后立即保存。已有接入系统时使用已保存密钥，不擅自重置旧密钥。
3. 如果个人主体账号被提示未实名，按官方说明到公众平台「设置与开发 → 人员设置 → 管理员信息」完成实名；非个人主体若提示主体未认证，则按平台要求处理。不要把个人管理员实名和付费微信认证混为一谈。
4. 在「接口管理 → 接口权限与额度」检查新增草稿、获取草稿详情、获取草稿总数、上传发表内容中的图片、上传永久素材。鉴权通过不代表每个接口都有权限。
5. 在自己的终端运行：

```bash
bash /absolute/path/to/wechat-draft/scripts/run.sh configure
```

按提示输入 AppID 和 AppSecret。AppSecret 输入时不回显，保存在 `~/.config/wechat-draft/account.json`，文件权限为 `0600`。这是本机明文配置，不会写进项目仓库。不要将配置文件内容发给模型。也可由既有凭证管理工具注入 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`（须成对提供）；不要把真实值写进 shell 命令参数或版本控制。

6. 在「基础信息 → 开发密钥 → API IP 白名单」添加**实际执行脚本的公网出口 IP**，保留已有地址。家用网络、公司网络、VPN/代理可能有不同出口；不要填写 `127.0.0.1` 或 `192.168.*` 内网地址，也不要随意加入大网段。脚本遵循当前环境的代理设置；确认该出口由你控制。调用失败的 `40164`/`61004` 信息通常可帮助判断微信看到的 IP。
7. 运行连接检查：

```bash
bash /absolute/path/to/wechat-draft/scripts/run.sh doctor
```

这一步获取 token 并读取草稿数量，输出不含密钥。`89503` 表示需要管理员在微信端确认该调用；处理后再手动重试。网络权限受执行环境限制时按工具要求申请访问，不自行切换代理绕过限制。

上传草稿采用主动调用服务端 API，因此此流程无需填写消息推送 URL、消息校验 Token、EncodingAESKey 或网页授权域名，也无需仅为此购买服务器。若本机出口经常变化，后续可将执行环境迁至自己管理的固定出口服务器。

完成后可说：“用 wechat-draft，把这篇文章和这张封面放进公众号草稿箱。”
