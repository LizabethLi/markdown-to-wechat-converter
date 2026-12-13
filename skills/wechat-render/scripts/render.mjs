#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readArticle, Assets, hash, escapeHtml } from './input.mjs';
import { renderBrowser, listTemplates } from './browser.mjs';

const help = `本地 Markdown → 微信 HTML、预览与图片。只渲染，不上传。

node scripts/render.mjs --input article.md --out build/article
  --title 标题 --author 作者 --digest 摘要 --cover cover.jpg
  --template wechat-research --theme blue --mode compact
  --config wechat.config.json --asset-root ./attachments（可重复）
  --template-file custom-templates.json --source-url https://...
  --allow-remote-images   允许下载文章内的 HTTP(S) 图片
  --list-templates       列出内置模板与颜色
输出目录必须不存在，防止覆盖已有预览或上传回执。`;

function parseArgs(argv) {
    const args = {};
    const names = new Set(['input','out','title','author','digest','cover','template','theme','mode','config','asset-root','template-file','source-url','thumb-media-id']);
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (['--help','--list-templates','--allow-remote-images'].includes(arg)) { args[arg.slice(2).replaceAll('-', '_')] = true; continue; }
        const name = arg.slice(2);
        if (!arg.startsWith('--') || !names.has(name) || argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new Error(`未知参数或缺少值：${arg}`);
        const value = argv[++i];
        if (name === 'asset-root') (args.asset_roots ||= []).push(value);
        else args[name.replaceAll('-', '_')] = value;
    }
    return args;
}

export async function renderFile(input, out, options = {}) {
    const destination = path.resolve(out);
    try { await fs.access(destination); throw new Error('输出目录已存在，请使用新目录；已有预览和上传回执不会被覆盖。'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const article = await readArticle(input, options);
    const assets = new Assets(article, options.allow_remote_images);
    const cover = article.settings.cover ? await assets.resolve(article.settings.cover, true) : null;
    const rendered = await renderBrowser(article, assets, options);
    const problems = [];
    for (const [key, limit] of [['title',32],['author',16],['digest',120]]) if (Array.from(article.settings[key] || '').length > limit) problems.push(`${key} 超过 ${limit} 字，请调整元数据后重新渲染。`);
    if (article.settings.source_url) {
        let valid = false;
        try { valid = ['https:', 'http:'].includes(new URL(article.settings.source_url).protocol); } catch {}
        if (!valid || Buffer.byteLength(article.settings.source_url) > 1024) problems.push('source_url 需为 HTTP(S) 地址且不超过 1 KB。');
    }
    if (!cover && !article.settings.thumb_media_id) problems.push('缺少封面；预览可用，上传前需指定 cover 或永久 thumb_media_id。');
    if (Array.from(rendered.html).length >= 20_000 || Buffer.byteLength(rendered.html) >= 1_000_000) problems.push('导出的 HTML 超过当前草稿限制（少于 2 万字符且小于 1 MB）；正文未截断。');
    const settings = { ...article.settings };
    delete settings.asset_roots;
    delete settings.template_file;
    if (cover) settings.cover = cover.file;
    const manifest = {
        schema_version: 1, source: article.file, source_sha256: article.sourceHash,
        settings, html: 'article.html', html_sha256: hash(rendered.html),
        html_characters: Array.from(rendered.html).length, html_bytes: Buffer.byteLength(rendered.html),
        body_images: rendered.images, rasterized_visuals: rendered.rasterizedVisuals,
        template_name: rendered.templateName, theme_color: rendered.theme,
        styles_preserved: rendered.stylesUnchanged, ready_for_draft: problems.length === 0,
        problems, warnings: [...new Set(article.warnings)], assets: assets.records
    };
    const preview = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1">' +
        `<title>${escapeHtml(settings.title)}</title></head><body style="margin:0;background:#fff">` +
        `<header style="max-width:720px;margin:24px auto;padding:0 16px;box-sizing:border-box"><h1 style="font-size:26px">${escapeHtml(settings.title)}</h1>` +
        (settings.author ? `<p>${escapeHtml(settings.author)}</p>` : '') + '</header>' +
        `<main style="max-width:720px;margin:0 auto">${rendered.html}</main></body></html>`;
    manifest.preview_sha256 = hash(preview);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    const temporary = await fs.mkdtemp(path.join(path.dirname(destination), '.wechat-render-'));
    try {
        // Protect private article files even when --out is inside a Git checkout.
        await fs.writeFile(path.join(temporary, '.gitignore'), '# Generated private article files.\n*\n', { flag: 'wx' });
        await fs.mkdir(path.join(temporary, 'assets'));
        for (const [name, data] of assets.files) await fs.writeFile(path.join(temporary, name), data);
        await fs.writeFile(path.join(temporary, 'article.html'), rendered.html);
        await fs.writeFile(path.join(temporary, 'preview.html'), preview);
        await fs.writeFile(path.join(temporary, 'manifest.json'), JSON.stringify(manifest, null, 2));
        // Reserve destination exclusively before moving files into it.
        await fs.mkdir(destination);
        await fs.rename(path.join(temporary, '.gitignore'), path.join(destination, '.gitignore'));
        for (const name of await fs.readdir(temporary)) await fs.rename(path.join(temporary, name), path.join(destination, name));
    } finally { await fs.rm(temporary, { recursive: true, force: true }); }
    return { rendered: true, directory: destination, preview: path.join(destination, 'preview.html'),
        manifest: path.join(destination, 'manifest.json'), ready_for_draft: manifest.ready_for_draft,
        problems, warnings: manifest.warnings, html_characters: manifest.html_characters, body_images: rendered.images };
}

async function main() {
    try {
        const args = parseArgs(process.argv.slice(2));
        if (args.help) { console.log(help); return; }
        if (args.list_templates) { console.log(JSON.stringify(await listTemplates(), null, 2)); return; }
        if (!args.input || !args.out) throw new Error('请提供 --input 和 --out。使用 --help 查看示例。');
        console.log(JSON.stringify(await renderFile(args.input, args.out, args), null, 2));
    } catch (error) {
        console.error(JSON.stringify({ error: error.message }));
        process.exitCode = 1;
    }
}

// Node resolves module symlinks, while argv can still point at the agent's skill
// link. Compare real paths so installed commands execute as well as repo paths.
const entryPath = process.argv[1]
    ? await fs.realpath(process.argv[1]).catch(() => path.resolve(process.argv[1]))
    : null;
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) await main();
