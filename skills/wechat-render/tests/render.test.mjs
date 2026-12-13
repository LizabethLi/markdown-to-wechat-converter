import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { readArticle, Assets } from '../scripts/input.mjs';
import { renderFile } from '../scripts/render.mjs';

test('installed symlink CLI runs from a different working directory', async t => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'wechat-render-install-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    const installed = path.join(root, 'wechat-render');
    await fs.symlink(fileURLToPath(new URL('..', import.meta.url)), installed, 'dir');
    const result = spawnSync(process.execPath, [path.join(installed, 'scripts/render.mjs'), '--list-templates'],
        { cwd: root, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const listed = JSON.parse(result.stdout);
    assert(listed.templates.some(template => template.id === 'wechat-research'));
    assert(listed.themes.includes('blue'));
});

async function fixture(t) {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'wechat-render-test-'));
    t.after(() => fs.rm(root, { recursive: true, force: true }));
    const png = await sharp({ create: { width: 240, height: 100, channels: 3, background: '#237a83' } }).png().toBuffer();
    await fs.writeFile(path.join(root, 'figure.png'), png);
    return { root, input: path.join(root, 'article.md'), out: path.join(root, 'render') };
}

test('metadata precedence, duplicate title removal, and relative config paths', async t => {
    const f = await fixture(t);
    await fs.writeFile(path.join(f.root, 'wechat.config.json'), JSON.stringify({ theme: 'blue', cover: 'figure.png', author: '配置作者' }));
    await fs.writeFile(f.input, '---\ntitle: 我的文章\nauthor: Liz\n---\n# 我的文章\n\n## 小标题\n\n正文');
    const article = await readArticle(f.input, { theme: 'mint' });
    assert.equal(article.settings.theme, 'mint');
    assert.equal(article.settings.author, 'Liz');
    assert.equal(article.settings.cover, path.join(f.root, 'figure.png'));
    assert(!article.markdown.includes('title:'));
    assert(!article.markdown.includes('# 我的文章'));
    assert(article.markdown.includes('## 小标题'));
});

test('ambiguous Obsidian attachments and browser-only image references fail clearly', async t => {
    const f = await fixture(t);
    await fs.mkdir(path.join(f.root, 'attachments/a'), { recursive: true });
    await fs.mkdir(path.join(f.root, 'attachments/b'), { recursive: true });
    for (const folder of ['a','b']) await fs.copyFile(path.join(f.root,'figure.png'),path.join(f.root,`attachments/${folder}/same.png`));
    await fs.writeFile(f.input, '# 标题\n\n![[same.png]]');
    const article = await readArticle(f.input, { asset_roots: [path.join(f.root, 'attachments')] });
    const assets = new Assets(article);
    await assert.rejects(assets.resolve('same.png'), /附件重名/);
    await assert.rejects(assets.resolve('local-image://asset-old'), /网页会话/);
    await assert.rejects(assets.resolve('https://example.com/image.png'), /allow-remote-images/);
});

test('full local rendering handles formulas, Mermaid, code, images, and upload HTML', async t => {
    const f = await fixture(t);
    const source = `---
title: 本地渲染验证
author: Liz
cover: figure.png
template: wechat-research
theme: blue
---
# 本地渲染验证

## 本地文章

中文正文，包含**加粗**、*斜体*、[来源](https://example.com/)和行内代码 \`hello()\`。

- 第一点
- 第二点

![本地图片](figure.png)

行内公式 $E=mc^2$。

$$
\\frac{a+b}{c}=1
$$

\`\`\`mermaid
flowchart LR
    A[本地写作] --> B[渲染预览] --> C[草稿箱]
\`\`\`

\`\`\`python
def hello():
    return "中文"
\`\`\`

| 名称 | 数值 |
| --- | --- |
| 测试 | 123 |
`;
    await fs.writeFile(f.input, source);
    const result = await renderFile(f.input, f.out);
    assert.equal(result.ready_for_draft, true);
    const manifest = JSON.parse(await fs.readFile(result.manifest, 'utf8'));
    const html = await fs.readFile(path.join(f.out, 'article.html'), 'utf8');
    const preview = await fs.readFile(result.preview, 'utf8');
    assert.equal(manifest.rasterized_visuals, 3);
    assert.equal(manifest.body_images, 4);
    assert.equal(manifest.styles_preserved, true);
    assert(preview.includes(html));
    assert(!/<svg|data-wechat-|\sclass=|\starget=|data:image|Math Error/.test(html));
    assert(html.includes('E=mc^2'));
    assert(html.includes('中文正文'));
    assert(html.includes('return'));
    assert(!html.includes('title:'));
    for (const asset of manifest.assets) assert((await fs.stat(path.join(f.out,asset.file))).size < 1_000_000);
    assert.equal(await fs.readFile(f.input,'utf8'),source);
    await assert.rejects(renderFile(f.input, f.out), /已存在/);
});

test('research long-form output stays visually unchanged and fits the draft limit', async t => {
    const f = await fixture(t);
    const text = '这是一段用于评估排版后正文长度的中文测试内容。'.repeat(8).slice(0,160);
    await fs.writeFile(f.input, '# 长文验证\n\n' + Array(50).fill(text).join('\n\n'));
    const result = await renderFile(f.input, f.out, { template:'wechat-research', cover:path.join(f.root,'figure.png') });
    assert.equal(result.ready_for_draft, true);
    assert(result.html_characters < 20000);
    const manifest = JSON.parse(await fs.readFile(result.manifest,'utf8'));
    assert.equal(manifest.styles_preserved, true);
    const html = await fs.readFile(path.join(f.out,'article.html'),'utf8');
    assert.equal(html.split(text).length - 1,50);
});

test('missing cover allows local preview but marks it as not ready for upload', async t => {
    const f = await fixture(t);
    await fs.writeFile(f.input,'# 本地预览\n\n正文。');
    const result = await renderFile(f.input,f.out);
    assert.equal(result.ready_for_draft,false);
    assert(result.problems.some(message=>message.includes('缺少封面')));
    assert((await fs.stat(result.preview)).size > 0);
});

test('custom render output cannot be accidentally added to Git', async t => {
    const f = await fixture(t);
    await fs.writeFile(f.input, '# 私人文章\n\n正文。\n\n![图](figure.png)');
    const runGit = args => {
        const result = spawnSync('git', ['-c', 'core.excludesFile=/dev/null', ...args],
            { cwd: f.root, encoding: 'utf8' });
        assert.equal(result.status, 0, result.stderr);
        return result.stdout;
    };
    runGit(['init', '--quiet']);
    await renderFile(f.input, f.out, { cover: path.join(f.root, 'figure.png') });
    runGit(['add', '.']);
    const staged = runGit(['ls-files', '-z']).split('\0').filter(Boolean);
    assert(staged.includes('article.md'));
    assert(!staged.some(file => file.startsWith('render/')), staged.join('\n'));
    const preview = await fs.readFile(path.join(f.out, 'preview.html'), 'utf8');
    assert(preview.includes('正文。'));
});

test('opt-in simplified default style preserves full long-article text, links and nine images', async t => {
    const f = await fixture(t);
    const paragraph = '完整保留中文正文、观点与来源，精简仅作用于排版样式。'.repeat(5);
    const sections = Array.from({length:9}, (_, section) => `## 章节 ${section + 1}\n\n`
        + Array.from({length:6}, (_, i) => `${paragraph} [时间 ${section}-${i}](https://example.com/talk?t=${section * 6 + i})`).join('\n\n')
        + `\n\n![配图 ${section + 1}](figure.png)\n\n*原始 PPT 第 ${section + 1} 页*`);
    await fs.writeFile(f.input, '# 精简样式长文\n\n' + sections.join('\n\n'));
    const cover = path.join(f.root,'figure.png');
    const baseline = await renderFile(f.input, f.out, {cover});
    const simple = await renderFile(f.input, path.join(f.root,'simple'), {cover,simplify_styles:true});
    const original = await fs.readFile(path.join(baseline.directory,'article.html'),'utf8');
    const html = await fs.readFile(path.join(simple.directory,'article.html'),'utf8');
    const text = body => body.replace(/<[^>]*>/g,'');
    assert.equal(text(html),text(original));
    assert.deepEqual(html.match(/href="[^"]*"/g),original.match(/href="[^"]*"/g));
    assert.deepEqual(html.match(/src="[^"]*"/g),original.match(/src="[^"]*"/g));
    assert.equal(simple.body_images,9);
    assert.equal(simple.ready_for_draft,true);
    assert(simple.html_characters < baseline.html_characters);
    assert(simple.warnings.some(w => w.includes('精简样式')));
    await assert.rejects(readArticle(f.input,{simplify_styles:'true'}),/必须是 true 或 false/);
    await assert.rejects(readArticle(f.input,{template:'wechat-research',simplify_styles:true}),/仅支持/);
});

test('default long article keeps every paragraph while avoiding CSS longhand expansion', async t => {
    const f = await fixture(t);
    const paragraph = '默认模板长文应完整保留，颜色、字体和段落间距保持不变。'.repeat(5);
    const source = '# 默认长文\n\n' + Array.from({length:60}, (_, i) =>
        `${paragraph} [来源 ${i}](https://example.com/talk?t=${i})`).join('\n\n');
    await fs.writeFile(f.input, source);
    const result = await renderFile(f.input, f.out, {cover:path.join(f.root,'figure.png')});
    const html = await fs.readFile(path.join(f.out,'article.html'),'utf8');
    assert.equal(result.ready_for_draft, true);
    assert.equal(html.split(paragraph).length-1, 60);
    assert(html.includes('来源 59'));
    assert(html.includes('PingFang SC'));
    assert(!html.includes('text-decoration-thickness:initial'));
});

test('invalid diagrams fail instead of exporting a fallback code block', async t => {
    const f = await fixture(t);
    await fs.writeFile(f.input,'# 错误图表\n\n```mermaid\nthis is not a valid chart\n```');
    await assert.rejects(renderFile(f.input,f.out),/Mermaid 无法渲染/);
    await assert.rejects(fs.access(f.out));
});

test('all five existing templates export normalized text, links, lists and code', async t => {
    const f = await fixture(t);
    await fs.writeFile(f.input,'# 模板验证\n\n## 小标题\n\n正文**加粗**，[来源](https://example.com/)。\n\n- 一\n- 二\n\n`hello()`');
    for (const template of ['wechat-default','wechat-minimal','wechat-magazine','wechat-editorial','wechat-research']) {
        const result = await renderFile(f.input,path.join(f.root,template),{template,cover:path.join(f.root,'figure.png')});
        const html = await fs.readFile(path.join(result.directory,'article.html'),'utf8');
        assert.equal(result.ready_for_draft,true,template);
        assert(!/\sclass=|\starget=|\srel=|data-wechat-/.test(html),template);
        for (const text of ['小标题','正文','加粗','来源','hello()']) assert(html.includes(text),`${template}: ${text}`);
    }
});

test('static WebP images become local uploadable copies and raw scripts are rejected', async t => {
    const f=await fixture(t);
    await sharp(path.join(f.root,'figure.png')).webp().toFile(path.join(f.root,'figure.webp'));
    await fs.writeFile(f.input,'# 图片验证\n\n![图](figure.webp)');
    const result=await renderFile(f.input,f.out);
    const manifest=JSON.parse(await fs.readFile(result.manifest,'utf8'));
    assert.equal(manifest.body_images,1);
    assert(manifest.assets[0].file.endsWith('.png'));
    assert(manifest.warnings.length>0);
    await fs.writeFile(f.input,'# HTML 检查\n\n<img src="figure.png" onerror="alert(1)">');
    await assert.rejects(renderFile(f.input,path.join(f.root,'unsafe')),/事件属性/);
});

test('oversized articles retain their complete preview and block upload readiness', async t => {
    const f=await fixture(t);
    const paragraph='完整保留正文，不自动截断。'.repeat(20);
    await fs.writeFile(f.input,'# 超长文验证\n\n'+Array(100).fill(paragraph).join('\n\n'));
    const result=await renderFile(f.input,f.out,{cover:path.join(f.root,'figure.png')});
    assert.equal(result.ready_for_draft,false);
    assert(result.problems.some(problem=>problem.includes('HTML 超过')));
    const html=await fs.readFile(path.join(f.out,'article.html'),'utf8');
    assert.equal(html.split(paragraph).length-1,100);
});
