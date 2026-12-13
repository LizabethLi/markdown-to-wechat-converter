import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { parse } from 'yaml';
import sharp from 'sharp';

export const hash = value => crypto.createHash('sha256').update(value).digest('hex');
export const escapeHtml = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const keys = new Set(['title', 'author', 'digest', 'cover', 'thumb_media_id', 'source_url', 'template', 'theme', 'mode', 'asset_roots', 'template_file', 'open_comments', 'fans_only', 'simplify_styles']);

async function exists(file) { try { return (await fs.stat(file)).isFile(); } catch { return false; } }

export async function readArticle(input, options = {}) {
    const file = path.resolve(input);
    const source = (await fs.readFile(file, 'utf8')).replace(/^\uFEFF/, '');
    const base = path.dirname(file);
    const configPath = options.config ? path.resolve(options.config) : path.join(base, 'wechat.config.json');
    let config = {};
    if (options.config || await exists(configPath)) {
        config = JSON.parse(await fs.readFile(configPath, 'utf8'));
        if (!config || Array.isArray(config) || typeof config !== 'object') throw new Error('wechat.config.json 必须为对象。');
        for (const key of Object.keys(config)) if (!keys.has(key)) throw new Error(`未知配置项：${key}`);
        for (const key of ['cover', 'template_file']) if (config[key]) config[key] = path.resolve(path.dirname(configPath), config[key]);
        if (config.asset_roots) config.asset_roots = config.asset_roots.map(root => path.resolve(path.dirname(configPath), root));
    }
    let markdown = source;
    let metadata = {};
    if (/^---\s*\r?\n/.test(source)) {
        const match = source.match(/^---[^\S\r\n]*\r?\n([\s\S]*?)\r?\n---[^\S\r\n]*(?:\r?\n|$)/);
        if (!match) throw new Error('文章开头的 YAML 元数据没有结束分隔线。');
        const parsed = parse(match[1], { maxAliasCount: 20 }) || {};
        if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error('文章元数据必须为 YAML 对象。');
        metadata = Object.fromEntries(Object.entries(parsed).filter(([key]) => keys.has(key)));
        markdown = source.slice(match[0].length);
        for (const key of ['cover', 'template_file']) if (metadata[key]) metadata[key] = path.resolve(base, metadata[key]);
        if (metadata.asset_roots) metadata.asset_roots = metadata.asset_roots.map(root => path.resolve(base, root));
    }
    const overrides = Object.fromEntries(Object.entries(options).filter(([key, value]) => keys.has(key) && value !== undefined));
    for (const key of ['cover', 'template_file']) if (overrides[key]) overrides[key] = path.resolve(overrides[key]);
    if (overrides.asset_roots) overrides.asset_roots = overrides.asset_roots.map(root => path.resolve(root));
    const settings = { template: 'wechat-default', theme: 'purple', mode: 'compact', ...config, ...metadata, ...overrides };
    const firstHeading = markdown.trimStart().match(/^#\s+([^\n]+)(?:\n|$)/);
    if (!settings.title && firstHeading) settings.title = firstHeading[1].replace(/\s+#+\s*$/, '').trim();
    if (typeof settings.title !== 'string' || !settings.title.trim()) throw new Error('请通过首个一级标题、YAML title 或 --title 提供文章标题。');
    if (firstHeading && firstHeading[1].replace(/\s+#+\s*$/, '').trim() === settings.title.trim()) {
        markdown = markdown.trimStart().slice(firstHeading[0].length);
    }
    if (!markdown.trim()) throw new Error('文章正文为空。');
    if (!['compact', 'standard'].includes(settings.mode)) throw new Error('mode 只能是 compact 或 standard。');
    for (const key of ['title', 'author', 'digest', 'cover', 'thumb_media_id', 'source_url', 'template', 'theme', 'template_file']) {
        if (settings[key] !== undefined && typeof settings[key] !== 'string') throw new Error(`${key} 必须是字符串。`);
    }
    for (const key of ['open_comments', 'fans_only', 'simplify_styles']) if (settings[key] !== undefined && typeof settings[key] !== 'boolean') throw new Error(`${key} 必须是 true 或 false。`);
    if (settings.simplify_styles && settings.template !== 'wechat-default') throw new Error('simplify_styles 当前仅支持 wechat-default 模板。');
    if (settings.fans_only && !settings.open_comments) throw new Error('fans_only 需要先启用 open_comments。');
    if (settings.asset_roots && (!Array.isArray(settings.asset_roots) || settings.asset_roots.some(root => typeof root !== 'string'))) throw new Error('asset_roots 必须是路径数组。');
    const warnings = [];
    if (settings.simplify_styles) warnings.push('已启用默认模板的精简样式：统一容器文字样式、合并标题样式、简化配图装饰，链接改用原生下划线；保留文字、链接地址、配图和图注。');
    markdown = markdown.replace(/!\[\[([^\]\n]+)\]\]/g, (_match, target) => {
        const [name, width] = target.split('|');
        if (width) warnings.push(`Obsidian 图片 ${name} 的尺寸由模板控制。`);
        return `![](<${encodeURI(name.trim()).replaceAll('#', '%23').replaceAll('?', '%3F')}>)`;
    });
    const customTemplates = settings.template_file ? JSON.parse(await fs.readFile(settings.template_file, 'utf8')) : null;
    return { file, base, sourceHash: hash(source), markdown, settings, customTemplates, warnings };
}

async function findByName(root, name, matches, budget) {
    for (const entry of await fs.readdir(root, { withFileTypes: true })) {
        if (--budget.count < 0) throw new Error('附件目录过大，请提供更具体的 asset_roots 或图片相对路径。');
        if (entry.name.startsWith('.')) continue;
        const file = path.join(root, entry.name);
        if (entry.isDirectory()) await findByName(file, name, matches, budget);
        else if (entry.isFile() && entry.name.normalize('NFC') === name.normalize('NFC')) matches.add(await fs.realpath(file));
    }
}

export class Assets {
    constructor(article, allowRemote = false) {
        this.article = article;
        this.allowRemote = allowRemote;
        this.files = new Map();
        this.sources = new Map();
        this.records = [];
    }

    async localFile(reference) {
        const decoded = decodeURIComponent(reference);
        const direct = path.resolve(this.article.base, decoded);
        if (await exists(direct)) return direct;
        const matches = new Set();
        for (const root of this.article.settings.asset_roots || []) {
            const exact = path.resolve(root, decoded);
            if (await exists(exact)) matches.add(await fs.realpath(exact));
            else if (path.basename(decoded) === decoded) await findByName(root, decoded, matches, { count: 10000 });
        }
        if (matches.size > 1) throw new Error(`附件重名：${reference}。请写明图片相对路径。`);
        if (!matches.size) throw new Error(`找不到图片：${reference}。相对路径以文章所在目录解析。`);
        return [...matches][0];
    }

    async read(reference) {
        if (/^local-image:/i.test(reference)) throw new Error('local-image:// 只存在于网页会话中，请先把图片保存到文章附件目录。');
        if (/^data:/i.test(reference)) {
            const match = reference.match(/^data:image\/[a-z0-9.+-]+;base64,([a-z0-9+/=\s]+)$/i);
            if (!match || match[1].length > 30_000_000) throw new Error('图片 Data URL 格式不支持或超过 20 MB。');
            return Buffer.from(match[1], 'base64');
        }
        if (/^https?:\/\//i.test(reference)) {
            if (!this.allowRemote) throw new Error('文章含远程图片；下载需加 --allow-remote-images，或先保存为本地附件。');
            const response = await fetch(reference, { signal: AbortSignal.timeout(30000) });
            if (!response.ok || !response.body) throw new Error(`远程图片下载失败，HTTP ${response.status}。`);
            const chunks = [];
            let length = 0;
            for await (const chunk of response.body) {
                length += chunk.length;
                if (length > 20_000_000) throw new Error('远程图片超过 20 MB。');
                chunks.push(chunk);
            }
            return Buffer.concat(chunks);
        }
        if (/^[a-z][a-z0-9+.-]*:/i.test(reference) || reference.startsWith('//')) throw new Error('图片地址需为本地路径、HTTP(S) 或 Base64 图片。');
        const file = await this.localFile(reference);
        if ((await fs.stat(file)).size > 20_000_000) throw new Error('本地图片超过 20 MB，请先缩小副本。');
        return fs.readFile(file);
    }

    async add(buffer, source, cover = false) {
        const metadata = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata();
        if ((metadata.pages || 1) > 1) throw new Error(`图片包含动画或多页：${source}。请明确选择一张静态图片。`);
        const limit = cover ? 10_000_000 : 1_000_000;
        let result = buffer;
        let format = metadata.format;
        if (!['jpeg', 'png'].includes(format) || metadata.orientation > 1 || buffer.length >= limit) {
            const image = sharp(buffer, { limitInputPixels: 40_000_000 }).rotate();
            result = await image.png().toBuffer();
            format = 'png';
            if (result.length >= limit) {
                outer: for (const width of [2000, 1600, 1200, 900]) {
                    for (const quality of [88, 76, 64]) {
                        result = await image.clone().resize({ width, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality, mozjpeg: true }).toBuffer();
                        format = 'jpeg';
                        if (result.length < limit) break outer;
                    }
                }
            }
            this.article.warnings.push(`已转换/压缩图片副本：${source}；原文件保留。`);
        }
        if (result.length >= limit) throw new Error(`图片无法压缩到上传限制以内：${source}`);
        const name = `assets/${hash(result).slice(0, 24)}.${format === 'jpeg' ? 'jpg' : 'png'}`;
        this.files.set(name, result);
        this.records.push({ source: source.startsWith('data:') ? '[embedded image]' : source, file: name, bytes: result.length, sha256: hash(result), cover });
        return { file: name, dataUrl: `data:image/${format};base64,${result.toString('base64')}` };
    }

    async resolve(reference, cover = false) {
        const key = `${cover}:${reference}`;
        if (!this.sources.has(key)) this.sources.set(key, await this.add(await this.read(reference), reference.startsWith('data:') ? '[embedded image]' : reference, cover));
        return this.sources.get(key);
    }
}
