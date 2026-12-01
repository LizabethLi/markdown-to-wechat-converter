// Browser UI for importing rich-text styles into local-only custom templates.
const CustomTemplateUI = {
    candidates: [],
    mapping: {},
    initialized: false,
    analysisController: null,
    styleOverrides: {},
    textColors: [],
    roleLabels: { h1: '文章标题', h2: '章节标题', h3: '小标题', paragraph: '正文', blockquote: '引用', bold: '加粗强调', italic: '斜体', link: '链接', caption: '图注', hr: '分隔线' },

    init() {
        if (this.initialized || typeof CustomTemplateManager === 'undefined') return;
        this.initialized = true;
        if (typeof TemplateManager !== 'undefined') {
            CustomTemplateManager.registerStoredTemplates(TemplateManager);
        }
        const button = document.getElementById('customTemplateButton');
        const closeButton = document.getElementById('customTemplateClose');
        const analyzeButton = document.getElementById('customTemplateAnalyze');
        const skipAIButton = document.getElementById('customTemplateSkipAI');
        const saveButton = document.getElementById('customTemplateSave');
        const cancelButton = document.getElementById('customTemplateCancel');
        const exportButton = document.getElementById('customTemplateExport');
        const importInput = document.getElementById('customTemplateImport');
        const pasteSurface = document.getElementById('customTemplatePaste');
        if (button) button.addEventListener('click', () => this.open());
        if (closeButton) closeButton.addEventListener('click', () => this.close());
        if (analyzeButton) analyzeButton.addEventListener('click', () => this.analyze());
        if (skipAIButton) skipAIButton.addEventListener('click', () => this.continueManually());
        if (saveButton) saveButton.addEventListener('click', () => this.save());
        if (cancelButton) cancelButton.addEventListener('click', () => this.close());
        if (exportButton) exportButton.addEventListener('click', () => this.exportJson(true));
        if (pasteSurface) pasteSurface.addEventListener('paste', event => this.handlePaste(event));
        if (importInput) importInput.addEventListener('change', async event => {
            const file = event.target.files && event.target.files[0];
            if (!file) return;
            try {
                this.importJson(await file.text());
                const status = document.getElementById('customTemplateStatus');
                if (status) status.textContent = '模板导入完成。';
            } catch (error) {
                const status = document.getElementById('customTemplateStatus');
                if (status) {
                    status.textContent = error && error.message ? error.message : '模板导入失败';
                    status.classList.add('warning');
                }
            } finally {
                event.target.value = '';
            }
        });
        document.querySelectorAll('[data-custom-template-role]').forEach(select => {
            select.addEventListener('change', () => {
                if (this.analysisController) this.continueManually();
                this.mapping[select.dataset.customTemplateRole] = select.value;
                delete this.styleOverrides[select.dataset.customTemplateRole];
                this.renderPreview();
                this.renderStyleDetails();
            });
        });
    },

    open() {
        this.stopAnalysis();
        const modal = document.getElementById('customTemplateModal');
        const result = document.getElementById('customTemplateResult');
        const paste = document.getElementById('customTemplatePaste');
        const status = document.getElementById('customTemplateStatus');
        if (!modal) return;
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        if (result) result.hidden = true;
        if (status) status.textContent = '复制一段喜欢的公众号排版，粘贴到下方。';
        this.candidates = [];
        this.mapping = {};
        this.styleOverrides = {};
        this.textColors = [];
        this.renderLibrary();
        if (paste) {
            paste.innerHTML = '';
            paste.focus();
        }
    },

    close() {
        this.stopAnalysis();
        const modal = document.getElementById('customTemplateModal');
        if (!modal) return;
        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
        const paste = document.getElementById('customTemplatePaste');
        if (paste) paste.replaceChildren();
    },

    stopAnalysis() {
        const controller = this.analysisController;
        this.analysisController = null;
        if (controller) controller.abort();
        const analyzeButton = document.getElementById('customTemplateAnalyze');
        const skipAIButton = document.getElementById('customTemplateSkipAI');
        if (analyzeButton) analyzeButton.disabled = false;
        if (skipAIButton) skipAIButton.hidden = true;
    },

    continueManually() {
        this.stopAnalysis();
        const status = document.getElementById('customTemplateStatus');
        if (status) status.textContent = '已跳过 AI，可以手动调整下方样式并保存。';
    },

    insertFragmentAtCursor(target, fragment) {
        const selection = window.getSelection();
        let range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
        if (!range || !target.contains(range.commonAncestorContainer)) {
            range = document.createRange();
            range.selectNodeContents(target);
            range.collapse(false);
        }
        range.deleteContents();
        const lastNode = fragment.lastChild;
        range.insertNode(fragment);
        if (lastNode && selection) {
            range.setStartAfter(lastNode);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
        }
    },

    handlePaste(event) {
        const target = event && event.currentTarget;
        const clipboard = event && event.clipboardData;
        if (!target || !clipboard) return;
        const html = clipboard.getData('text/html');
        const plain = clipboard.getData('text/plain');
        if (!html && !plain) return;
        event.preventDefault();
        const sourceFragment = this.parseHtmlSource(plain);
        if (sourceFragment) {
            this.insertFragmentAtCursor(target, sourceFragment);
        } else if (html) {
            const template = document.createElement('template');
            template.innerHTML = html;
            this.insertFragmentAtCursor(target, this.sanitizeReference(template.content));
        } else {
            const fragment = document.createDocumentFragment();
            fragment.appendChild(document.createTextNode(plain));
            this.insertFragmentAtCursor(target, fragment);
        }
    },

    parseHtmlSource(text) {
        const source = String(text || '').trim();
        // Source copied from an editor may arrive as text/plain, even when
        // text/html contains an escaped, syntax-highlighted copy of that source.
        if (!/^(?:<!--[\s\S]*?-->\s*)*<(?:html|body|p|h[1-6]|section|article|div|span|blockquote|ul|ol|li|table|strong|b|em|i|font|br|hr)(?:\s|>)/i.test(source)) return null;
        const template = document.createElement('template');
        template.innerHTML = source;
        return this.sanitizeReference(template.content);
    },

    sanitizeInlineStyle(element) {
        if (!element || !element.style) return;
        const declarations = {};
        for (let index = 0; index < element.style.length; index += 1) {
            const cssName = element.style[index];
            const property = cssName.replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase());
            declarations[property] = element.style.getPropertyValue(cssName);
        }
        const safe = CustomTemplateManager.sanitizeStyle(declarations);
        element.removeAttribute('style');
        Object.entries(safe).forEach(([property, value]) => {
            try { element.style[property] = value; } catch (_) {}
        });
    },

    sanitizeReference(source) {
        const clone = source.cloneNode(true);
        clone.querySelectorAll('script,style,iframe,object,embed,form,input,button,meta,link,template,svg,img,picture,video,audio,source,track').forEach(node => node.remove());
        clone.querySelectorAll('*').forEach(element => {
            Array.from(element.attributes || []).forEach(attribute => {
                const name = attribute.name.toLowerCase();
                const value = String(attribute.value || '').trim();
                if (name.startsWith('on') || name === 'srcdoc' || name === 'formaction') {
                    element.removeAttribute(attribute.name);
                    return;
                }
                if ((name === 'href' || name === 'src' || name === 'poster') && /^(?:javascript|vbscript|file|data):/i.test(value)) {
                    element.removeAttribute(attribute.name);
                }
            });
            this.sanitizeInlineStyle(element);
        });
        return clone;
    },

    extractCandidates(source) {
        const safe = this.sanitizeReference(source);
        const sandbox = document.createElement('div');
        sandbox.className = 'custom-template-sandbox';
        sandbox.setAttribute('aria-hidden', 'true');
        while (safe.firstChild) sandbox.appendChild(safe.firstChild);
        Array.from(sandbox.childNodes).forEach(node => {
            if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) return;
            const paragraph = document.createElement('p');
            node.replaceWith(paragraph);
            paragraph.appendChild(node);
        });
        document.body.appendChild(sandbox);
        try {
            const properties = [
                'color', 'backgroundColor', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle',
                'lineHeight', 'letterSpacing', 'wordSpacing', 'textAlign', 'textDecoration', 'textIndent', 'opacity',
                'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
                'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
                'border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
                'borderColor', 'borderStyle', 'borderWidth', 'borderRadius', 'boxShadow',
                'whiteSpace', 'wordBreak', 'overflowWrap'
            ];
            const snapshots = [];
            const blocks = 'h1,h2,h3,h4,h5,h6,p,blockquote,li,section,article,div,td,th,figcaption,hr';
            const inline = 'span,strong,b,em,i,font,a';
            const typography = new Set(['color', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'wordSpacing', 'textDecoration']);
            // Read the elements that actually paint text. A wrapper's computed
            // color can differ from every nested span that contains its words.
            const runsByElement = new WeakMap();
            const computedCache = new WeakMap();
            const colors = new Map();
            const computedFor = element => {
                if (!computedCache.has(element)) computedCache.set(element, getComputedStyle(element));
                return computedCache.get(element);
            };
            const walker = document.createTreeWalker(sandbox, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                const sample = node.textContent.replace(/\s+/g, ' ').trim();
                const owner = node.parentElement;
                if (!sample || !owner || !owner.getClientRects().length) continue;
                const computed = computedFor(owner);
                if (computed.visibility === 'hidden' || computed.visibility === 'collapse') continue;
                const style = Object.fromEntries([...typography].map(property => [property, computed[property]]));
                const run = { style, sample, length: sample.length, emphasis: owner.closest('strong,b,em,i,a') };
                for (let ancestor = owner; ancestor && ancestor !== sandbox; ancestor = ancestor.parentElement) {
                    if (!runsByElement.has(ancestor)) runsByElement.set(ancestor, []);
                    runsByElement.get(ancestor).push(run);
                }
                const existing = colors.get(style.color);
                if (!existing) colors.set(style.color, { color: style.color, sample: sample.slice(0, 40), count: sample.length });
                else existing.count += sample.length;
            }
            this.textColors = [...colors.values()].sort((a, b) => b.count - a.count);
            const dominantCache = new WeakMap();
            const textStyleFor = (element, preferPlain = false) => {
                let cached = dominantCache.get(element);
                if (!cached) { cached = {}; dominantCache.set(element, cached); }
                const key = preferPlain ? 'plain' : 'all';
                if (cached[key]) return cached[key];
                let runs = runsByElement.get(element) || [];
                const plain = runs.filter(run => !run.emphasis);
                if (preferPlain && plain.length) runs = plain;
                const groups = new Map();
                for (const run of runs) {
                    const signature = JSON.stringify(run.style);
                    if (!groups.has(signature)) groups.set(signature, { style: run.style, length: 0 });
                    groups.get(signature).length += run.length;
                }
                cached[key] = [...groups.values()].sort((a, b) => b.length - a.length)[0]?.style || computedFor(element);
                return cached[key];
            };
            sandbox.querySelectorAll(`${blocks},${inline}`).forEach(element => {
                const tag = element.tagName.toLowerCase();
                const sample = tag === 'hr' ? '分隔线' : String(element.innerText || element.textContent || '').replace(/\s+/g, ' ').trim();
                if (!sample) return;
                const nestedBlocks = element.querySelectorAll(blocks).length;
                if (['section', 'article', 'div', 'span'].includes(tag) && nestedBlocks > 0) return;
                const parentCandidate = element.parentElement.closest(`${blocks},${inline}`);
                const isNestedInline = element.matches(inline) && parentCandidate !== sandbox && sandbox.contains(parentCandidate);
                const computed = computedFor(element);
                if (computed.display === 'none' || computed.visibility === 'hidden' || !element.getClientRects().length) return;
                let role = { h1:'h1', h2:'h2', h3:'h3', p:'paragraph', blockquote:'blockquote', strong:'bold', b:'bold', em:'italic', i:'italic', a:'link', figcaption:'caption', hr:'hr' }[tag] || '';
                if (role === 'paragraph' && /^(?:图(?:\s*\d+|[：:｜|])|Figure\b|Fig\.)/i.test(sample)) role = 'caption';
                if (isNestedInline) {
                    const parentStyle = computedFor(element.parentElement);
                    if (!role && parseFloat(computed.fontWeight) >= 600 && parseFloat(parentStyle.fontWeight) < 600) role = 'bold';
                    if (!role && computed.fontStyle === 'italic' && parentStyle.fontStyle !== 'italic') role = 'italic';
                    if (!['bold', 'italic', 'link'].includes(role)) return;
                    const block = element.parentElement.closest(blocks);
                    const surroundingStyle = block && sandbox.contains(block) ? textStyleFor(block, true) : parentStyle;
                    const textStyle = textStyleFor(element);
                    // Inline emphasis inherits the surrounding paragraph size and
                    // spacing, preserving only its own typographic differences.
                    const style = {};
                    typography.forEach(property => {
                        if (textStyle[property] && textStyle[property] !== surroundingStyle[property]) style[property] = textStyle[property];
                    });
                    // A paragraph consisting entirely of colored emphasis may
                    // share that color with its dominant text snapshot. Keep
                    // the emphasis color when the block itself is different.
                    if (block && textStyle.color !== computedFor(block).color) style.color = textStyle.color;
                    if (role === 'bold') style.fontWeight = textStyle.fontWeight;
                    if (role === 'italic') style.fontStyle = textStyle.fontStyle;
                    if (role === 'link' && !style.color) style.color = 'inherit';
                    snapshots.push({ sample, textLength: sample.length, role, style });
                    return;
                }
                // Keep block spacing while reading the dominant normal text
                // style, including paragraphs split across several spans.
                const textStyle = textStyleFor(element, true);
                const style = {};
                const hasVisibleBorder = ['Top', 'Right', 'Bottom', 'Left']
                    .some(side => parseFloat(computed[`border${side}Width`]) > 0);
                properties.forEach(property => {
                    const value = typography.has(property) ? textStyle[property] : computed[property];
                    if (property.startsWith('border') && property !== 'borderRadius' && !hasVisibleBorder) return;
                    if (value && value !== 'auto') {
                        style[property] = value;
                    }
                });
                snapshots.push({ sample, textLength: sample.length, role, style });
            });
            return CustomTemplateManager.buildCandidatesFromSnapshots(snapshots);
        } finally {
            sandbox.remove();
        }
    },

    async analyze() {
        const paste = document.getElementById('customTemplatePaste');
        const status = document.getElementById('customTemplateStatus');
        const analyzeButton = document.getElementById('customTemplateAnalyze');
        const skipAIButton = document.getElementById('customTemplateSkipAI');
        const resultPanel = document.getElementById('customTemplateResult');
        if (!paste || !status) return;
        this.stopAnalysis();
        this.styleOverrides = {};
        if (resultPanel) resultPanel.hidden = true;
        if (!String(paste.innerText || paste.textContent || '').trim()) {
            status.textContent = '请先粘贴一段带排版的内容。';
            status.classList.add('warning');
            return;
        }
        status.classList.remove('warning');
        status.textContent = '正在提取排版样式…';
        if (analyzeButton) analyzeButton.disabled = true;
        const controller = new AbortController();
        this.analysisController = controller;
        try {
            // Also accept source already typed or pasted before this version loaded.
            const sourceFragment = this.parseHtmlSource(paste.innerText || paste.textContent);
            if (sourceFragment) paste.replaceChildren(sourceFragment);
            const plainTextOnly = !paste.querySelector('[style],h1,h2,h3,h4,h5,h6,p,blockquote,strong,b,em,i');
            this.candidates = this.extractCandidates(paste);
            if (!this.candidates.length) throw new Error('没有找到可用的文字。请粘贴包含正文或标题的排版内容，也可以直接粘贴 HTML 源码。');
            this.mapping = CustomTemplateManager.defaultMapping(this.candidates);
            this.renderMappingControls();
            this.renderPreview();
            if (resultPanel) resultPanel.hidden = false;
            if (plainTextOnly) {
                status.textContent = '只读到纯文本，未包含原文排版；当前使用基础样式。要提取原文样式，请复制带格式的内容或粘贴 HTML 源码。';
                return;
            }
            if (this.candidates.every(candidate => candidate.role)) {
                status.textContent = '已按原文结构提取文字与间距，无需等待 AI。展开「字体与间距」可核对和调整数值。';
                return;
            }
            if (skipAIButton) skipAIButton.hidden = false;
            const stages = {
                checking: '正在检查 Chrome 本地 AI… 也可以直接手动调整并保存。',
                downloading: 'Chrome 本地模型尚未就绪，正在等待下载… 也可以直接手动保存。',
                loading: '正在加载 Chrome 本地模型… 也可以直接手动保存。',
                classifying: 'Chrome 本地 AI 正在识别样式… 也可以直接手动保存。'
            };
            const languageModel = typeof LanguageModel !== 'undefined' ? LanguageModel : null;
            const result = await CustomTemplateManager.classifyCandidates(
                this.candidates,
                languageModel,
                progress => {
                    if (this.analysisController === controller) status.textContent = `正在下载 Chrome 本地模型… ${Math.round(progress * 100)}%（也可直接手动保存）`;
                },
                {
                    signal: controller.signal,
                    timeoutMs: 30000,
                    onState: stage => { if (this.analysisController === controller) status.textContent = stages[stage]; }
                }
            );
            if (this.analysisController !== controller) return;
            this.mapping = result.mapping;
            if (result.mode === 'ai') {
                status.textContent = '已由 Chrome 本地 AI 自动识别。你可以直接保存，也可以调整下方结果。';
            } else if (result.reason === 'error') {
                status.textContent = 'Chrome 本地 AI 本次未能完成识别，已切换到手动调整。';
            } else if (result.reason === 'low-confidence') {
                status.textContent = 'Chrome 本地 AI 的判断不确定，已切换到手动调整。';
            } else if (result.reason === 'timeout') {
                status.textContent = '等待本地 AI 已超过 30 秒，已切换到手动调整，可直接保存；模型就绪后可以重新分析。';
            } else if (result.reason === 'cancelled') {
                status.textContent = '已跳过 AI，可以手动调整下方样式并保存。';
            } else {
                status.textContent = '当前浏览器不支持本地 AI，已生成基础结果，你可以手动调整。';
            }
            this.renderMappingControls();
            this.renderPreview();
        } catch (error) {
            status.textContent = error && error.message ? error.message : '模板识别失败，请换一段内容重试。';
            status.classList.add('warning');
        } finally {
            if (this.analysisController === controller) this.stopAnalysis();
        }
    },

    renderMappingControls() {
        this.renderTextColors();
        document.querySelectorAll('[data-custom-template-role]').forEach(select => {
            const role = select.dataset.customTemplateRole;
            select.innerHTML = '';
            const empty = document.createElement('option');
            empty.value = '';
            empty.textContent = '不设置';
            select.appendChild(empty);
            this.candidates.forEach(candidate => {
                const option = document.createElement('option');
                option.value = candidate.id;
                option.textContent = `${candidate.role ? this.roleLabels[candidate.role] + ' · ' : ''}${candidate.sample || '未命名样式'} · ${candidate.style.fontSize || '继承正文'}${candidate.style.color ? ' · ' + candidate.style.color : ''}`;
                select.appendChild(option);
            });
            select.value = this.mapping[role] || '';
        });
        this.renderStyleDetails();
    },

    renderTextColors() {
        const container = document.getElementById('customTemplateColors');
        if (!container) return;
        container.replaceChildren();
        container.hidden = !this.textColors.length;
        if (!this.textColors.length) return;
        const title = document.createElement('strong');
        title.textContent = `识别到 ${this.textColors.length} 种文字颜色`;
        const hint = document.createElement('p');
        hint.textContent = '可在各类样式的「字体与间距 → 文字颜色」中选用。模板按文字类型应用颜色。';
        const list = document.createElement('div');
        list.className = 'custom-template-color-list';
        for (const item of this.textColors) {
            const chip = document.createElement('span');
            chip.className = 'custom-template-color-chip';
            chip.dataset.textColor = item.color;
            chip.title = `${item.color} · ${item.sample}`;
            const swatch = document.createElement('i');
            swatch.style.backgroundColor = item.color;
            swatch.setAttribute('aria-hidden', 'true');
            chip.append(swatch, document.createTextNode(`${item.color} · ${item.sample.slice(0, 12)}`));
            list.appendChild(chip);
        }
        container.append(title, hint, list);
    },

    selectedStyle(role) {
        const id = this.mapping[role];
        const candidate = this.candidates.find(item => item.id === id);
        return CustomTemplateManager.sanitizeStyle({ ...(candidate ? candidate.style : {}), ...this.styleOverrides[role] });
    },

    renderStyleDetails() {
        const fields = [
            ['fontFamily', '字体（含中文回退）', 'text'], ['fontSize', '字号 px', 'number'],
            ['lineHeight', '行高 px', 'number'], ['letterSpacing', '字距 px', 'number'],
            ['wordSpacing', '词距 px', 'number'], ['marginTop', '段前 px', 'number'],
            ['marginBottom', '段后 px', 'number'], ['textIndent', '首行缩进 px', 'number'],
            ['fontWeight', '字重', 'text'], ['color', '文字颜色', 'text']
        ];
        document.querySelectorAll('[data-custom-template-role]').forEach(select => {
            const role = select.dataset.customTemplateRole;
            const card = select.parentElement;
            let details = card.querySelector('details');
            if (!details) {
                details = document.createElement('details');
                const summary = document.createElement('summary');
                summary.textContent = '字体与间距';
                details.appendChild(summary);
                card.appendChild(details);
                fields.forEach(([property, title, type]) => {
                    const label = document.createElement('label');
                    label.textContent = title;
                    const input = document.createElement('input');
                    input.type = type;
                    if (type === 'number') input.step = 'any';
                    input.dataset.styleProperty = property;
                    input.setAttribute('aria-label', `${this.roleLabels[role]} · ${title}`);
                    input.addEventListener('input', () => {
                        if (this.analysisController) this.continueManually();
                        this.styleOverrides[role] ||= {};
                        const value = input.value.trim();
                        const cssValue = type === 'number' && value ? `${value}px` : value;
                        if (!value) delete this.styleOverrides[role][property];
                        else if (CSS.supports(property.replace(/[A-Z]/g, ch => `-${ch.toLowerCase()}`), cssValue)) this.styleOverrides[role][property] = cssValue;
                        this.renderPreview();
                        this.renderStyleSummary(card, role);
                    });
                    label.appendChild(input);
                    if (property === 'color') {
                        const picker = document.createElement('select');
                        picker.dataset.sourceColor = '';
                        picker.setAttribute('aria-label', `${this.roleLabels[role]} · 选用原文颜色`);
                        picker.addEventListener('change', () => {
                            if (!picker.value) return;
                            input.value = picker.value;
                            input.dispatchEvent(new Event('input', { bubbles: true }));
                        });
                        label.appendChild(picker);
                    }
                    details.appendChild(label);
                });
            }
            const style = this.selectedStyle(role);
            fields.forEach(([property, _title, type]) => {
                const input = details.querySelector(`[data-style-property="${property}"]`);
                const value = style[property] || '';
                input.value = type === 'number' ? (Number.isFinite(parseFloat(value)) ? String(parseFloat(value)) : '') : value;
                input.placeholder = '继承';
            });
            const picker = details.querySelector('[data-source-color]');
            picker.replaceChildren(new Option('选用原文颜色…', ''));
            this.textColors.forEach(item => picker.appendChild(new Option(`${item.color} · ${item.sample.slice(0, 16)}`, item.color)));
            picker.value = this.textColors.some(item => item.color === style.color) ? style.color : '';
            picker.hidden = !this.textColors.length;
            this.renderStyleSummary(card, role);
        });
    },

    renderStyleSummary(card, role) {
        let summary = card.querySelector('.custom-template-style-summary');
        if (!summary) {
            summary = document.createElement('small');
            summary.className = 'custom-template-style-summary';
            card.insertBefore(summary, card.querySelector('details'));
        }
        const style = this.selectedStyle(role);
        summary.textContent = Object.keys(style).length
            ? `${style.fontSize || '继承字号'} · 行高 ${style.lineHeight || '继承'} · 字距 ${style.letterSpacing || '继承'} · 颜色 ${style.color || '继承'}`
            : '原文未提供，保留基础样式';
    },

    applyStyle(element, style) {
        if (!element) return;
        element.removeAttribute('style');
        Object.entries(CustomTemplateManager.sanitizeStyle(style)).forEach(([property, value]) => {
            try { element.style[property] = value; } catch (_) {}
        });
    },

    renderPreview() {
        const preview = document.getElementById('customTemplatePreview');
        if (!preview) return;
        preview.querySelectorAll('[data-preview-role]').forEach(element => {
            const role = element.dataset.previewRole;
            const style = this.selectedStyle(role);
            this.applyStyle(element, style);
            element.hidden = ['h1', 'h2', 'h3', 'blockquote', 'caption', 'hr'].includes(role) && !Object.keys(style).length;
        });
    },

    renderLibrary() {
        const container = document.getElementById('customTemplateLibrary');
        if (!container) return;
        container.replaceChildren();
        const definitions = CustomTemplateManager.loadDefinitions();
        if (!definitions.length) {
            const empty = document.createElement('p');
            empty.className = 'custom-template-library-empty';
            empty.textContent = '还没有保存个人模板。';
            container.appendChild(empty);
            return;
        }
        definitions.forEach(definition => {
            const row = document.createElement('div');
            row.className = 'custom-template-library-row';
            const input = document.createElement('input');
            input.type = 'text';
            input.maxLength = 40;
            input.value = definition.name;
            input.setAttribute('aria-label', `重命名 ${definition.name}`);
            const renameButton = document.createElement('button');
            renameButton.type = 'button';
            renameButton.className = 'btn';
            renameButton.textContent = '重命名';
            renameButton.addEventListener('click', () => this.rename(definition.id, input.value));
            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'btn custom-template-delete';
            deleteButton.textContent = '删除';
            deleteButton.addEventListener('click', () => this.remove(definition.id));
            row.append(input, renameButton, deleteButton);
            container.appendChild(row);
        });
    },

    refreshTemplateOptions(selectedId) {
        if (typeof UIController !== 'undefined') UIController.populateTemplateOptions();
        const templateSelect = document.getElementById('templateSelect');
        if (selectedId && templateSelect) templateSelect.value = selectedId;
    },

    rename(id, name) {
        const definition = CustomTemplateManager.loadDefinitions().find(item => item.id === id);
        if (!definition) return null;
        definition.name = String(name || '').trim() || '我的模板';
        const saved = CustomTemplateManager.saveDefinition(definition);
        CustomTemplateManager.registerDefinition(saved, TemplateManager);
        this.refreshTemplateOptions(TemplateManager.activeId);
        this.renderLibrary();
        return saved;
    },

    remove(id) {
        const removed = CustomTemplateManager.deleteDefinition(id);
        if (!removed) return false;
        if (TemplateManager.registry) delete TemplateManager.registry[id];
        if (TemplateManager.activeId === id) TemplateManager.setActive('wechat-default');
        this.refreshTemplateOptions(TemplateManager.activeId);
        this.renderLibrary();
        return true;
    },

    exportJson(download = true) {
        const json = CustomTemplateManager.exportDefinitions(CustomTemplateManager.loadDefinitions());
        if (download) {
            const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = url;
            anchor.download = 'wechat-custom-templates.json';
            anchor.click();
            setTimeout(() => URL.revokeObjectURL(url), 0);
        }
        return json;
    },

    importJson(json) {
        const imported = CustomTemplateManager.importDefinitions(json);
        imported.forEach(definition => CustomTemplateManager.registerDefinition(definition, TemplateManager));
        this.refreshTemplateOptions(TemplateManager.activeId);
        this.renderLibrary();
        return imported;
    },

    save() {
        const nameInput = document.getElementById('customTemplateName');
        const status = document.getElementById('customTemplateStatus');
        if (!this.candidates.length) return;
        try {
            const definition = CustomTemplateManager.buildDefinition(
                nameInput ? nameInput.value : '我的模板',
                this.candidates,
                this.mapping,
                undefined,
                this.styleOverrides
            );
            const baseTemplate = TemplateManager && typeof TemplateManager.get === 'function'
                ? TemplateManager.get('wechat-default')
                : null;
            const compiled = CustomTemplateManager.compileDefinition(definition, baseTemplate);
            CustomTemplateManager.saveDefinition(definition);
            TemplateManager.register(compiled);
            if (typeof UIController !== 'undefined') {
                UIController.populateTemplateOptions();
                const templateSelect = document.getElementById('templateSelect');
                if (templateSelect) templateSelect.value = definition.id;
                UIController.handleTemplateChange(definition.id);
            }
            if (status) status.textContent = '模板已保存在当前浏览器。';
            this.close();
            return definition;
        } catch (error) {
            if (status) {
                status.textContent = error && error.message ? error.message : '模板保存失败';
                status.classList.add('warning');
            }
            return null;
        }
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => CustomTemplateUI.init());
} else {
    CustomTemplateUI.init();
}

if (typeof window !== 'undefined') window.CustomTemplateUI = CustomTemplateUI;
