import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(skillRoot, '../..');
const origin = 'http://wechat-render.local';
const modules = path.join(skillRoot, 'node_modules');
const appScripts = [
    'config.js', 'template-manager.js', 'wechat-styles.js',
    'templates/wechat-default.js', 'templates/wechat-minimal.js', 'templates/wechat-magazine.js',
    'templates/wechat-editorial.js', 'templates/wechat-research.js', 'custom-template-manager.js',
    'math-renderer.js', 'markdown-converter.js', 'dependency-loader.js'
];

async function startBrowser() {
    try { return await chromium.launch({ headless: true }); }
    catch (error) {
        if (String(error.message).includes("Executable doesn't exist")) throw new Error('缺少 Chromium，请在 wechat-render 目录运行 npm run install-browser。');
        throw error;
    }
}

export async function renderBrowser(article, assets, options = {}) {
    const browser = await startBrowser();
    try {
        const context = await browser.newContext({ viewport: { width: 860, height: 1000 }, deviceScaleFactor: 2 });
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', error => pageErrors.push(error.message));
        // All page requests stay in this isolated local renderer; no app analytics,
        // logged-in browser storage, remote scripts or remote article requests.
        await page.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body:
                '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head>' +
                '<body style="margin:0;background:white"><main id="article" style="width:720px;margin:32px auto"></main></body></html>' });
            if (url.pathname.startsWith('/mathjax/')) {
                const base = path.join(modules, 'mathjax', 'es5');
                const target = path.resolve(base, decodeURIComponent(url.pathname.slice('/mathjax/'.length)));
                if (!target.startsWith(base + path.sep)) return route.abort();
                try { return route.fulfill({ contentType: 'application/javascript', body: await fs.readFile(target) }); }
                catch { return route.abort(); }
            }
            return route.abort();
        });
        await page.goto(origin);
        await page.addScriptTag({ path: path.join(repoRoot, 'js/vendor/marked-3.0.8.min.js') });
        for (const file of appScripts) await page.addScriptTag({ path: path.join(repoRoot, 'js', file) });
        const dependencies = await page.evaluate(md => DependencyLoader.getRequiredDependencies(md), article.markdown);
        if (dependencies.includes('mathjax')) {
            await page.evaluate(() => {
                window.MathJax = { loader: { paths: { mathjax: 'http://wechat-render.local/mathjax' } },
                    startup: { typeset: false }, svg: { fontCache: 'none' } };
            });
            await page.addScriptTag({ url: origin + '/mathjax/tex-svg.js' });
            await page.evaluate(async () => { await MathJax.startup.promise; });
        }
        if (dependencies.includes('mermaid')) await page.addScriptTag({ path: path.join(modules, 'mermaid/dist/mermaid.min.js') });
        if (dependencies.includes('highlight')) await page.addScriptTag({ path: path.join(modules, '@highlightjs/cdn-assets/highlight.min.js') });
        const info = await page.evaluate(async ({ markdown, settings, customTemplates }) => {
            if (customTemplates) {
                const imported = CustomTemplateManager.importDefinitions(customTemplates);
                imported.forEach(def => CustomTemplateManager.registerDefinition(def, TemplateManager));
            }
            if (!TemplateManager.get(settings.template)) throw new Error(`未知模板：${settings.template}`);
            const theme = AppConfig.themes[settings.theme]?.primary || settings.theme;
            if (!/^#(?:[a-f\d]{3}|[a-f\d]{6}|[a-f\d]{8})$/i.test(theme)) throw new Error(`未知主题色：${settings.theme}`);
            const failures = [];
            if (typeof mermaid !== 'undefined') {
                const render = mermaid.render.bind(mermaid);
                mermaid.render = async (...args) => {
                    try { return await render(...args); }
                    catch (error) { failures.push(error.message); throw error; }
                };
            }
            for (const name of ['createInlineRenderer', 'createDisplayRenderer']) {
                const factory = MathRenderer[name].bind(MathRenderer);
                MathRenderer[name] = () => {
                    const render = factory();
                    return latex => {
                        const fragment = document.createElement('template');
                        fragment.innerHTML = render(latex);
                        const svg = fragment.content.querySelector('svg');
                        if (!svg || fragment.content.querySelector('[data-mjx-error], [data-mml-node="merror"]')) throw new Error(`公式无法渲染：${latex}`);
                        svg.setAttribute('data-formula', latex);
                        return fragment.innerHTML;
                    };
                };
            }
            const html = await MarkdownConverter.convertMarkdownToWechat(markdown, settings.mode, theme, settings.template);
            if (failures.length) throw new Error(`Mermaid 无法渲染：${failures[0]}`);
            const fragment = document.createElement('template');
            fragment.innerHTML = html;
            for (const el of fragment.content.querySelectorAll('*')) {
                const tag = el.tagName.toLowerCase();
                if (['script','iframe','object','embed','link','base','form','input','video','audio'].includes(tag)
                    || (tag === 'style' && !el.closest('svg'))) throw new Error(`不支持的正文元素：${tag}`);
                for (const attr of [...el.attributes]) {
                    if (/^on/i.test(attr.name)) throw new Error(`正文不能带事件属性：${attr.name}`);
                    if (attr.name === 'style' && !el.closest('svg') && /url\s*\(|expression|@import|\\/i.test(attr.value)) throw new Error('正文样式不能引用外部资源。');
                }
                if (tag === 'a' && el.hasAttribute('href') && !/^(https?:\/\/|#)/i.test(el.getAttribute('href'))) throw new Error('正文链接仅支持 HTTP(S) 或锚点。');
            }
            const images = [...fragment.content.querySelectorAll('img')].map((image, index) => {
                const source = image.getAttribute('src');
                if (!source) throw new Error('正文图片缺少 src。');
                image.dataset.exportImage = String(index);
                image.removeAttribute('src');
                image.removeAttribute('srcset');
                image.removeAttribute('loading');
                return source;
            });
            document.getElementById('article').replaceChildren(fragment.content);
            if (settings.simplify_styles) {
                const wrapper = document.getElementById('article').firstElementChild;
                // Explicitly requested publishing variant. Keep the project's
                // renderer and default template, while reducing decorative CSS.
                wrapper.style.fontSize = '15px';
                wrapper.style.lineHeight = settings.mode === 'standard' ? '1.95' : '1.85';
                wrapper.style.color = '#333';
                wrapper.style.textAlign = 'left';
                for (const link of wrapper.querySelectorAll('a')) link.style.cssText = `color:${theme}`;
                for (const image of wrapper.querySelectorAll('img[data-export-image]')) {
                    image.style.removeProperty('height');
                    image.style.removeProperty('border-radius');
                    const caption = image.nextElementSibling;
                    if (caption?.tagName === 'P' && caption.textContent === image.alt) caption.style.removeProperty('font-style');
                }
                for (const rule of wrapper.querySelectorAll('hr')) rule.style.cssText = `border:0;height:1px;background:${theme};opacity:.35;margin:24px 0`;
                for (const paragraph of wrapper.querySelectorAll('p')) {
                    const span = paragraph.firstElementChild;
                    if (paragraph.childNodes.length !== 1 || span?.tagName !== 'SPAN'
                        || paragraph.style.borderLeftWidth !== '4px'
                        || [...span.attributes].some(attr => attr.name !== 'style')) continue;
                    for (const prop of [...span.style]) paragraph.style.setProperty(prop, span.style.getPropertyValue(prop));
                    paragraph.replaceChildren(...span.childNodes);
                    // A semantic heading already supplies the default bold face.
                    const heading = document.createElement('h2');
                    for (const attr of [...paragraph.attributes]) heading.setAttribute(attr.name, attr.value);
                    heading.replaceChildren(...paragraph.childNodes);
                    paragraph.replaceWith(heading);
                }
            }
            return { images, theme, templateName: TemplateManager.get(settings.template).name };
        }, article);
        for (const [index, reference] of info.images.entries()) {
            const asset = await assets.resolve(reference);
            await page.evaluate(async ({ index, asset }) => {
                const image = document.querySelector(`[data-export-image="${index}"]`);
                image.src = asset.dataUrl;
                image.dataset.exportFile = asset.file;
                await image.decode();
            }, { index, asset });
        }
        await page.evaluate(async () => { await document.fonts.ready; });
        const visuals = await page.evaluate(() => [...document.querySelectorAll('#article svg')]
            .filter(svg => !svg.parentElement?.closest('svg'))
            .map((svg, index) => {
                svg.dataset.exportVisual = String(index);
                const box = svg.getBoundingClientRect();
                return { index, width: box.width, height: box.height, formula: svg.dataset.formula || '',
                    verticalAlign: getComputedStyle(svg).verticalAlign, display: getComputedStyle(svg).display };
            }));
        for (const visual of visuals) {
            if (visual.width < 1 || visual.height < 1 || visual.width * visual.height > 12_000_000) throw new Error('公式或图表尺寸异常，请简化图表。');
            const buffer = await page.locator(`[data-export-visual="${visual.index}"]`).screenshot({ type: 'png', omitBackground: true });
            const asset = await assets.add(buffer, visual.formula ? `公式 ${visual.index + 1}` : `Mermaid ${visual.index + 1}`);
            await page.evaluate(async ({ visual, asset }) => {
                const svg = document.querySelector(`[data-export-visual="${visual.index}"]`);
                const image = document.createElement('img');
                image.src = asset.dataUrl;
                image.alt = visual.formula || 'Mermaid 图表';
                image.dataset.exportFile = asset.file;
                image.style.cssText = `width:${visual.width}px;max-width:100%;height:auto;vertical-align:${visual.verticalAlign};display:${visual.display};`;
                svg.replaceWith(image);
                await image.decode();
            }, { visual, asset });
        }
        const output = await page.evaluate(template => {
            const root = document.getElementById('article');
            const originalLength = root.innerHTML.length;
            const inherited = ['font-family','font-size','font-weight','font-style','line-height','color','text-align',
                'letter-spacing','word-spacing','text-transform','white-space','word-break','overflow-wrap','word-wrap'];
            // Remove only declarations whose absence leaves the actual computed value
            // unchanged. This respects heading UA styles and nested code/quote styles.
            const elements = [...root.querySelectorAll('*')];
            const before = elements.map(el => {
                const cs = getComputedStyle(el);
                return [...inherited.map(prop => cs.getPropertyValue(prop)), el.getBoundingClientRect().width, el.getBoundingClientRect().height];
            });
            // Factor repeated paragraph defaults onto an existing block wrapper.
            // Preserve the computed values of every descendant (including image
            // wrappers, headings, and code), so this never changes typography.
            const wrapper = root.children.length === 1 ? root.firstElementChild : null;
            if (template === 'wechat-default' && wrapper && ['SECTION', 'DIV'].includes(wrapper.tagName)
                && [...wrapper.childNodes].every(node => node.nodeType !== Node.TEXT_NODE || !node.textContent.trim())
                && [...wrapper.children].every(el => getComputedStyle(el).display === 'block')) {
                for (const prop of ['font-size', 'line-height', 'color', 'text-align']) {
                    const counts = new Map();
                    for (const el of wrapper.children) {
                        const value = el.style.getPropertyValue(prop);
                        if (value) counts.set(value, (counts.get(value) || 0) + 1);
                    }
                    const candidate = [...counts].sort((a, b) => b[1] - a[1])[0];
                    if (!candidate || candidate[1] < 4) continue;
                    wrapper.style.setProperty(prop, candidate[0]);
                    for (const [index, el] of elements.entries()) {
                        if (el === wrapper) continue;
                        const original = before[index][inherited.indexOf(prop)];
                        if (getComputedStyle(el).getPropertyValue(prop) !== original) el.style.setProperty(prop, original);
                    }
                }
            }
            for (const el of elements) {
                for (const prop of inherited) {
                    if (!el.style.getPropertyValue(prop)) continue;
                    const original = getComputedStyle(el).getPropertyValue(prop);
                    const value = el.style.getPropertyValue(prop);
                    const priority = el.style.getPropertyPriority(prop);
                    el.style.removeProperty(prop);
                    if (getComputedStyle(el).getPropertyValue(prop) !== original) el.style.setProperty(prop, value, priority);
                }
            }
            // CSSOM can also remove a redundant explicit border color when it
            // resolves to currentColor; keep only strictly shorter equivalents.
            for (const el of elements) {
                for (const prop of [...el.style].filter(prop => /border.*color$/.test(prop))) {
                    const saved = el.style.cssText;
                    const original = getComputedStyle(el).getPropertyValue(prop);
                    el.style.removeProperty(prop);
                    if (getComputedStyle(el).getPropertyValue(prop) !== original || el.style.cssText.length >= saved.length) el.style.cssText = saved;
                }
            }
            const stylesUnchanged = elements.every((el, index) => {
                const cs = getComputedStyle(el);
                const box = el.getBoundingClientRect();
                return (el === wrapper || inherited.every((prop, i) => cs.getPropertyValue(prop) === before[index][i]))
                    && Math.abs(box.width - before[index][inherited.length]) < 0.1
                    && Math.abs(box.height - before[index][inherited.length + 1]) < 0.1;
            });
            if (!stylesUnchanged) throw new Error('样式精简改变了排版，停止导出。');
            const tags = new Set('section div p span h1 h2 h3 h4 h5 h6 strong b em i u s del blockquote ul ol li pre code table thead tbody tfoot tr td th br hr img a sup sub figure figcaption'.split(' '));
            const attrs = new Set('style href src alt title width height colspan rowspan align start'.split(' '));
            const clone = root.cloneNode(true);
            for (const el of clone.querySelectorAll('*')) {
                if (!tags.has(el.tagName.toLowerCase())) throw new Error(`导出仍含不支持的元素：${el.tagName}`);
                if (el.tagName === 'IMG') el.src = el.dataset.exportFile;
                // cssText retains compact shorthands. Iterating CSSStyleDeclaration
                // expands margin, border, background, etc. into many longhands.
                // Preserve quoted font names verbatim; compact only CSS tokens.
                const css = el.style.cssText.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^"']+/g, part => {
                    if (/^["']/.test(part)) return part;
                    return part.replace(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/g, (_, r, g, b) => {
                        const hex = [r, g, b].map(n => Number(n).toString(16).padStart(2, '0')).join('');
                        return '#' + (/^(.)\1(.)\2(.)\3$/.test(hex) ? hex[0] + hex[2] + hex[4] : hex);
                    }).replace(/\b0px\b/g, '0').replace(/\s*([:;,])\s*/g, '$1');
                }).replace(/;$/, '');
                for (const attr of [...el.attributes]) if (!attrs.has(attr.name)) el.removeAttribute(attr.name);
                if (css) el.setAttribute('style', css); else el.removeAttribute('style');
            }
            return { html: clone.innerHTML, originalLength, stylesUnchanged, text: root.textContent,
                images: clone.querySelectorAll('img').length };
        }, article.settings.template);
        if (pageErrors.length) throw new Error(`渲染页面错误：${pageErrors[0]}`);
        if (options.capture) await page.screenshot({ path: options.capture, fullPage: true });
        return { ...output, theme: info.theme, templateName: info.templateName, rasterizedVisuals: visuals.length };
    } finally { await browser.close(); }
}

export async function listTemplates() {
    // No browser needed for metadata: the existing registry is evaluated with only
    // localStorage shims, exactly as the project's Node regression tests do.
    const vm = await import('node:vm');
    const context = vm.createContext({ localStorage: { getItem() { return null; } }, console });
    for (const file of appScripts.filter(file => file !== 'dependency-loader.js')) {
        vm.runInContext(await fs.readFile(path.join(repoRoot, 'js', file), 'utf8'), context);
    }
    return vm.runInContext('({templates:TemplateManager.list(),themes:Object.keys(AppConfig.themes)})', context);
}
