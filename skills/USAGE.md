# Skill 安装与使用

普通使用只需仓库 README 的安装命令或引导语。两个 Skill 与安装器都放在 `skills/`；网页与 Skill 共用仓库 `js/`，因此安装器下载完整项目。

## 安装选项

在已下载的项目目录运行：

```bash
bash skills/install.sh
```

安装到其他 agent 的技能目录，由 agent 根据自身配置选择 `--dest`：

```bash
bash skills/install.sh --dest /absolute/agent-skills --no-open
```

可选参数：

- `--skill wechat-render`：只注册排版 Skill；默认注册两个。
- `--no-open`：生成示例但不打开浏览器，适合 agent 调用。
- `--no-preview`：跳过示例渲染。
- `--no-register`：只准备本地运行环境。
- `--dir /absolute/project`：指定下载位置；已有有效目录会复用，其他目录不覆盖。
- `--ref 分支或提交`：下载指定版本，默认 `main`。

远程入口的选项放在 `bash -s --` 后，例如：

```bash
curl -fsSL https://raw.githubusercontent.com/LizabethLi/markdown-to-wechat-converter/main/skills/install.sh | bash -s -- --dest /absolute/agent-skills --no-open
```

默认技能目录是 `$CODEX_HOME/skills`，未设置时为 `~/.codex/skills`。安装器创建软链接，重复运行不会复制多份；识别同一项目旧目录的链接后会迁移到 `skills/`，其他来源的同名技能保留并报错。安装完成后保留项目目录，按客户端方式重新加载技能。

安装器自动复用 Python 3.12+；缺少时通过 [uv](https://docs.astral.sh/uv/guides/install-python/) 下载项目专用 Python。Node 不满足 22.12+ 时，从 Node 官方下载校验后的 Node 22，随后安装锁定依赖和 Chromium。运行环境、安装状态与预览放在 `.wechat-tools/`，不修改 shell 配置或系统默认 Node。首次安装需要联网；精简 Linux 环境若缺少 Chromium 系统库，会显示浏览器的具体缺失信息，不会擅自执行 sudo。

## 一个启动入口

以下命令在仓库根目录执行；从其他目录使用 `skills/run.sh` 的绝对路径。也可直接调用已安装 Skill 的 `scripts/run.sh`。

```bash
bash skills/run.sh demo
bash skills/run.sh render --list-templates
bash skills/run.sh render --input /absolute/article.md --out /absolute/build/article-v1
bash skills/run.sh draft prepare --rendered /absolute/build/article-v1 --out /absolute/wechat-jobs/article-v1
```

启动入口自动选择已准备好的运行环境，锁文件变化时更新依赖。不会要求用户手动执行 npm 命令或切换 Node。修改代码直接生效；更新项目源代码后运行 `bash skills/install.sh --no-open` 可重新检查安装。重复运行远程安装命令会复用现有代码，不会自动覆盖本地修改；需要新版时让 agent 下载新版本到新目录或在 Git checkout 中正常更新。

## 公众号账号

仅生成本地预览不需要公众号凭证。上传前由账号所有人在自己的交互终端执行：

```bash
bash skills/run.sh draft configure
bash skills/run.sh draft doctor
```

AppSecret 隐藏输入，默认保存在仓库外的 `~/.config/wechat-draft/account.json`，已有配置不会覆盖。全局 `--config /absolute/private/account.json` 可指定其他凭证文件；也可由凭证管理工具成对注入 `WECHAT_APP_ID`、`WECHAT_APP_SECRET`。不把真实密钥放到聊天、Git 或示例里。

文章旁的 `wechat.config.json` 用于模板、作者和封面，不是公众号凭证。准备好文章后可对 agent 说“用 wechat-draft 把文章和封面放进我的公众号草稿箱”，或执行：

```bash
bash skills/run.sh draft send --markdown /absolute/article.md --cover /absolute/cover.jpg --out /absolute/wechat-jobs/article-v1
```

账号权限与 IP 白名单见 [首次配置](wechat-draft/references/setup.md)；排版设置见 [渲染用法](wechat-render/references/usage.md)。最终发表由用户在微信后台完成。

## 私密输出与维护

每个新渲染/草稿输出目录自带 `.gitignore`，普通 `git add` 不会收录正文、图片、清单与回执；已跟踪文件或强制添加仍需自行处理。不要删除回执来重试结果不确定的上传。账号配置和原稿建议保存在仓库外。

开发回归：

```bash
python3 -m unittest discover -s skills/tests -p 'test_*.py'
python3 -m unittest discover -s skills/wechat-draft/scripts -p 'test_*.py'
.wechat-tools/bin/node --test skills/wechat-render/tests/*.test.mjs
node --test tests/*.test.js
```
