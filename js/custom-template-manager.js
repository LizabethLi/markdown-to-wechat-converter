// Local-only custom WeChat templates with optional Chrome built-in AI classification.
(function(root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.CustomTemplateManager = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
    const STORAGE_KEY = 'wechat-custom-templates-v1';
    const MAX_TEMPLATES = 20;
    const ROLES = ['h1', 'h2', 'h3', 'paragraph', 'blockquote', 'bold', 'italic', 'link', 'caption', 'hr'];
    const SAFE_PROPERTIES = new Set([
        'color', 'backgroundColor', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle',
        'lineHeight', 'letterSpacing', 'wordSpacing', 'textAlign', 'textDecoration', 'textIndent', 'opacity',
        'textDecorationLine', 'textDecorationColor', 'textDecorationStyle', 'textDecorationThickness',
        'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
        'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
        'border', 'borderTop', 'borderRight', 'borderBottom', 'borderLeft',
        'borderColor', 'borderStyle', 'borderWidth', 'borderRadius', 'boxShadow',
        'borderTopColor', 'borderTopStyle', 'borderTopWidth',
        'borderRightColor', 'borderRightStyle', 'borderRightWidth',
        'borderBottomColor', 'borderBottomStyle', 'borderBottomWidth',
        'borderLeftColor', 'borderLeftStyle', 'borderLeftWidth',
        'display', 'width', 'maxWidth', 'minWidth', 'height', 'maxHeight',
        'verticalAlign', 'whiteSpace', 'wordBreak', 'overflowWrap', 'boxSizing'
    ]);
    const DANGEROUS_CSS = /(?:[;{}]|url\s*\(|image-set\s*\(|expression\s*\(|javascript\s*:|vbscript\s*:|data\s*:|@import|behavior\s*:|<|>|[\u0000-\u0008\u000b\u000c\u000e-\u001f])/i;

    function getStorage(storage) {
        if (storage) return storage;
        try { return localStorage; } catch (_) { return null; }
    }

    function safeId(id) {
        const value = String(id || '').trim();
        return /^custom:[a-z0-9][a-z0-9-]{0,63}$/i.test(value) ? value : '';
    }

    function createId() {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return `custom:${crypto.randomUUID()}`;
        }
        return `custom:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
    }

    function safeName(name) {
        return String(name || '我的模板').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 40) || '我的模板';
    }

    function sanitizeStyle(style) {
        const clean = {};
        if (!style || typeof style !== 'object') return clean;
        for (const [property, rawValue] of Object.entries(style)) {
            if (!SAFE_PROPERTIES.has(property)) continue;
            const value = String(rawValue || '').trim();
            if (!value || value.length > (property === 'fontFamily' ? 512 : 160) || DANGEROUS_CSS.test(value)) continue;
            clean[property] = value;
        }
        return clean;
    }

    function normalizeMapping(mapping, candidates) {
        const ids = new Set((candidates || []).map(candidate => candidate.id));
        const normalized = {};
        ROLES.forEach(role => {
            const id = mapping && typeof mapping[role] === 'string' ? mapping[role] : '';
            normalized[role] = ids.has(id) ? id : '';
        });
        return normalized;
    }

    function fontSize(candidate) {
        const match = String(candidate && candidate.style && candidate.style.fontSize || '').match(/[\d.]+/);
        return match ? Number(match[0]) : 0;
    }

    function defaultMapping(candidates) {
        const list = Array.isArray(candidates) ? candidates : [];
        if (!list.length) return Object.fromEntries(ROLES.map(role => [role, '']));
        const mapping = Object.fromEntries(ROLES.map(role => [role, '']));
        const mostUsed = items => [...items].sort((a, b) =>
            (b.totalTextLength || b.textLength || 0) - (a.totalTextLength || a.textLength || 0))[0];
        ROLES.forEach(role => { mapping[role] = mostUsed(list.filter(c => c.role === role))?.id || ''; });
        const untyped = list.filter(candidate => !candidate.role);
        const paragraph = list.find(candidate => candidate.id === mapping.paragraph) || mostUsed(untyped);
        if (!mapping.paragraph) mapping.paragraph = paragraph?.id || '';
        // Only infer roles for flattened markup. Semantic h2/h3 must keep their
        // original level, and a missing h1 or quote must remain unassigned.
        const bySize = [...untyped].filter(c => c !== paragraph && fontSize(c) > fontSize(paragraph))
            .sort((a, b) => fontSize(b) - fontSize(a));
        ['h1', 'h2', 'h3'].forEach((role, index) => {
            if (!mapping[role]) mapping[role] = bySize[index]?.id || '';
        });
        const quote = untyped.find(candidate => {
            const style = candidate.style || {};
            const background = style.backgroundColor;
            return !bySize.includes(candidate) && !!(style.borderLeft
                || (background && !/^(?:#fff(?:fff)?|white|rgb\(255,\s*255,\s*255\)|rgba\(0,\s*0,\s*0,\s*0\))$/i.test(background)));
        });
        if (!mapping.blockquote) mapping.blockquote = quote?.id || '';
        return normalizeMapping(mapping, list);
    }

    function buildCandidatesFromSnapshots(snapshots, limit = 60) {
        const groups = new Map();
        for (const snapshot of Array.isArray(snapshots) ? snapshots : []) {
            const style = sanitizeStyle(snapshot && snapshot.style);
            if (!Object.keys(style).length) continue;
            const role = ROLES.includes(snapshot.role) ? snapshot.role : '';
            const signature = role + JSON.stringify(Object.entries(style).sort(([a], [b]) => a.localeCompare(b)));
            const textLength = Math.max(0, Number(snapshot.textLength) || 0);
            const sample = String(snapshot.sample || '').replace(/\s+/g, ' ').trim().slice(0, 80);
            const existing = groups.get(signature);
            if (!existing) {
                groups.set(signature, { sample, textLength, totalTextLength: textLength, count: 1, role, style });
            } else {
                existing.totalTextLength += textLength;
                existing.count++;
                if (textLength > existing.textLength) {
                    existing.sample = sample;
                    existing.textLength = textLength;
                }
            }
        }
        return Array.from(groups.values()).slice(0, Math.max(1, Number(limit) || 60)).map((candidate, index) => ({
            id: `style-${index + 1}`,
            ...candidate
        }));
    }

    function buildDefinition(name, candidates, mapping, id, overrides = {}) {
        const list = Array.isArray(candidates) ? candidates : [];
        const normalized = normalizeMapping(mapping, list);
        const byId = new Map(list.map(candidate => [candidate.id, candidate]));
        const styles = {};
        ROLES.forEach(role => {
            const candidate = byId.get(normalized[role]);
            const style = sanitizeStyle({ ...(candidate ? candidate.style : {}), ...overrides[role] });
            if (Object.keys(style).length) styles[role] = style;
        });
        return {
            schemaVersion: 1,
            id: safeId(id) || createId(),
            name: safeName(name),
            baseTemplate: 'wechat-default',
            styles,
            createdAt: new Date().toISOString()
        };
    }

    function isDefinition(value) {
        return !!(value && value.schemaVersion === 1 && safeId(value.id)
            && typeof value.name === 'string' && value.styles && typeof value.styles === 'object');
    }

    function normalizeDefinition(value) {
        if (!isDefinition(value)) return null;
        const styles = {};
        ROLES.forEach(role => {
            if (value.styles[role]) styles[role] = sanitizeStyle(value.styles[role]);
        });
        return {
            schemaVersion: 1,
            id: safeId(value.id),
            name: safeName(value.name),
            baseTemplate: 'wechat-default',
            styles,
            createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date().toISOString()
        };
    }

    function loadDefinitions(storage) {
        const target = getStorage(storage);
        if (!target) return [];
        try {
            const parsed = JSON.parse(target.getItem(STORAGE_KEY) || '[]');
            if (!Array.isArray(parsed)) return [];
            return parsed.map(normalizeDefinition).filter(Boolean).slice(0, MAX_TEMPLATES);
        } catch (_) {
            return [];
        }
    }

    function saveDefinition(definition, storage) {
        const target = getStorage(storage);
        const normalized = normalizeDefinition(definition);
        if (!target || !normalized) throw new Error('自定义模板格式无效');
        const existing = loadDefinitions(target).filter(item => item.id !== normalized.id);
        target.setItem(STORAGE_KEY, JSON.stringify([normalized, ...existing].slice(0, MAX_TEMPLATES)));
        return normalized;
    }

    function deleteDefinition(id, storage) {
        const target = getStorage(storage);
        if (!target) return false;
        const existing = loadDefinitions(target);
        const next = existing.filter(item => item.id !== id);
        if (next.length === existing.length) return false;
        target.setItem(STORAGE_KEY, JSON.stringify(next));
        return true;
    }

    function exportDefinitions(definitions) {
        const templates = (Array.isArray(definitions) ? definitions : [])
            .map(normalizeDefinition)
            .filter(Boolean)
            .slice(0, MAX_TEMPLATES);
        return JSON.stringify({ schemaVersion: 1, templates }, null, 2);
    }

    function importDefinitions(json, storage) {
        const target = getStorage(storage);
        if (!target) throw new Error('无法访问浏览器模板存储');
        let parsed;
        try {
            parsed = typeof json === 'string' ? JSON.parse(json) : json;
        } catch (_) {
            throw new Error('导入模板格式无效');
        }
        if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.templates)) {
            throw new Error('导入模板格式无效');
        }
        const templates = parsed.templates.map(normalizeDefinition).filter(Boolean).slice(0, MAX_TEMPLATES);
        if (templates.length !== parsed.templates.length) throw new Error('导入模板格式无效');
        const importedIds = new Set(templates.map(definition => definition.id));
        const existing = loadDefinitions(target).filter(definition => !importedIds.has(definition.id));
        target.setItem(STORAGE_KEY, JSON.stringify([...templates, ...existing].slice(0, MAX_TEMPLATES)));
        return templates;
    }

    function toCss(style) {
        return Object.entries(sanitizeStyle(style)).map(([property, value]) => {
            const cssName = property.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
            return `${cssName}:${value}`;
        }).join(';');
    }

    function escapeHtmlAttribute(value) {
        return String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function compileDefinition(definition, baseTemplate) {
        const normalized = normalizeDefinition(definition);
        if (!normalized || !baseTemplate || typeof baseTemplate.getStyles !== 'function') {
            throw new Error('无法编译自定义模板');
        }
        return {
            id: normalized.id,
            name: `我的 · ${normalized.name}`,
            custom: true,
            getStyles(mode, themeColor) {
                const base = baseTemplate.getStyles(mode, themeColor);
                const styles = { ...base };
                const renderers = {
                    h1: (css) => (_m, text) => `<h1 style="${css}">${text}</h1>`,
                    h2: (css) => (_m, text) => `<h2 style="${css}">${text}</h2>`,
                    h3: (css) => (_m, text) => `<h3 style="${css}">${text}</h3>`,
                    paragraph: (css) => (_m, text) => String(text || '').trim() ? `<p style="${css}">${text}</p>` : '',
                    blockquote: (css) => (_m, text) => `<blockquote style="${css}"><p style="margin:0;">${text}</p></blockquote>`,
                    bold: (css) => (_m, text) => `<strong style="${css}">${text}</strong>`,
                    italic: (css) => (_m, text) => `<em style="${css}">${text}</em>`,
                    link: (css) => (_m, text, url) => `<a href="${escapeHtmlAttribute(url)}" style="${css}">${text}</a>`,
                    caption: (css) => (_m, text) => `<p style="${css}">${text}</p>`,
                    hr: (css) => () => `<hr style="${css}">`
                };
                ROLES.forEach(role => {
                    const css = escapeHtmlAttribute(toCss(normalized.styles[role]));
                    if (css && renderers[role]) styles[role] = renderers[role](css);
                });
                if (normalized.styles.caption) {
                    const body = styles.paragraph;
                    styles.paragraph = (_m, text) => {
                        const plain = String(text || '').replace(/<[^>]*>/g, '').trim();
                        return /^(?:图(?:\s*\d+|[：:｜|])|Figure\b|Fig\.)/i.test(plain)
                            ? styles.caption(null, text) : body(null, text);
                    };
                }
                return styles;
            }
        };
    }

    function registerDefinition(definition, templateManager) {
        const manager = templateManager || (typeof TemplateManager !== 'undefined' ? TemplateManager : null);
        if (!manager || typeof manager.register !== 'function') return null;
        const base = typeof manager.get === 'function' ? manager.get('wechat-default') : null;
        if (!base) return null;
        const compiled = compileDefinition(definition, base);
        manager.register(compiled);
        return compiled;
    }

    function registerStoredTemplates(templateManager, storage) {
        return loadDefinitions(storage).map(definition => registerDefinition(definition, templateManager)).filter(Boolean);
    }

    function responseSchema() {
        return {
            type: 'object',
            properties: Object.fromEntries(ROLES.map(role => [role, { type: 'string' }])),
            required: [...ROLES],
            additionalProperties: false
        };
    }

    async function classifyCandidates(candidates, languageModel, onProgress, controls = {}) {
        const fallback = { mode: 'manual', reason: 'unsupported', mapping: defaultMapping(candidates) };
        if (controls.signal && controls.signal.aborted) return { ...fallback, reason: 'cancelled' };
        if (!languageModel || typeof languageModel.availability !== 'function' || typeof languageModel.create !== 'function') {
            return fallback;
        }
        const options = {
            expectedInputs: [{ type: 'text', languages: ['en'] }],
            expectedOutputs: [{ type: 'text', languages: ['en'] }]
        };
        const controller = new AbortController();
        let session;
        let finished = false;
        let timedOut = false;
        const destroy = value => {
            try { if (value && typeof value.destroy === 'function') value.destroy(); } catch (_) {}
        };
        const cancel = () => controller.abort();
        const cancelled = new Promise((_, reject) => {
            controller.signal.addEventListener('abort', () => reject(new Error('AI classification cancelled')), { once: true });
        });
        // Bound each await even if a browser implementation ignores AbortSignal.
        const wait = promise => Promise.race([promise, cancelled]);
        const timeoutMs = Number.isFinite(controls.timeoutMs) && controls.timeoutMs > 0 ? controls.timeoutMs : 30000;
        const timer = setTimeout(() => { timedOut = true; cancel(); }, timeoutMs);
        if (controls.signal) controls.signal.addEventListener('abort', cancel, { once: true });
        const notifyState = state => {
            if (!finished && !controller.signal.aborted && typeof controls.onState === 'function') controls.onState(state);
        };
        try {
            notifyState('checking');
            const availability = await wait(languageModel.availability(options));
            if (availability === 'unavailable') return fallback;
            if (controller.signal.aborted) return { ...fallback, reason: timedOut ? 'timeout' : 'cancelled' };
            notifyState(availability === 'downloadable' || availability === 'downloading' ? 'downloading' : 'loading');
            session = await wait(Promise.resolve(languageModel.create({
                ...options,
                signal: controller.signal,
                monitor(monitor) {
                    if (!monitor || typeof monitor.addEventListener !== 'function') return;
                    monitor.addEventListener('downloadprogress', event => {
                        if (!finished && !controller.signal.aborted && typeof onProgress === 'function') {
                            onProgress(Math.min(1, Math.max(0, Number(event.loaded) || 0)));
                        }
                    });
                }
            })).then(created => {
                if (finished || controller.signal.aborted) {
                    destroy(created);
                    throw new Error('AI session arrived after cancellation');
                }
                return created;
            }));
            const fingerprints = (candidates || []).map(candidate => ({
                id: candidate.id,
                role: candidate.role || '',
                textLength: Number(candidate.textLength) || 0,
                style: sanitizeStyle(candidate.style)
            }));
            const prompt = [
                'Classify each visual style fingerprint from a rich-text article.',
                `Return the candidate id best suited for these roles: ${ROLES.join(', ')}.`,
                'Preserve explicit semantic roles. Do not invent a heading level or quote absent from the source.',
                'Use an empty string when no candidate fits. Base the decision only on style and text length.',
                JSON.stringify(fingerprints)
            ].join('\n');
            notifyState('classifying');
            const result = await wait(session.prompt(prompt, { responseConstraint: responseSchema(), signal: controller.signal }));
            const parsed = JSON.parse(result);
            const mapping = normalizeMapping(parsed, candidates);
            ROLES.forEach(role => {
                if (candidates.some(candidate => candidate.role === role)) mapping[role] = fallback.mapping[role];
            });
            const required = [mapping.h1, mapping.h2, mapping.paragraph];
            if (required.some(id => !id) || new Set(required).size !== required.length) {
                return { mode: 'manual', reason: 'low-confidence', mapping: defaultMapping(candidates) };
            }
            return { mode: 'ai', reason: '', mapping };
        } catch (error) {
            return { ...fallback, reason: timedOut ? 'timeout' : controller.signal.aborted ? 'cancelled' : 'error', error };
        } finally {
            finished = true;
            clearTimeout(timer);
            if (controls.signal) controls.signal.removeEventListener('abort', cancel);
            destroy(session);
        }
    }

    return {
        storageKey: STORAGE_KEY,
        roles: [...ROLES],
        sanitizeStyle,
        buildCandidatesFromSnapshots,
        defaultMapping,
        buildDefinition,
        loadDefinitions,
        saveDefinition,
        deleteDefinition,
        exportDefinitions,
        importDefinitions,
        compileDefinition,
        registerDefinition,
        registerStoredTemplates,
        classifyCandidates,
        responseSchema
    };
});
