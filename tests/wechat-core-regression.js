// Shared DOM integration checks. Use an isolated app iframe: inputs are replaced.
// Clipboard writes are captured in memory; the system clipboard is never touched.
(function() {
    const PIXEL = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nUwAAAAASUVORK5CYII=';

    async function runWechatCoreRegression(w) {
        const doc = w.document;
        const input = doc.getElementById('markdownInput');
        const preview = doc.getElementById('preview');
        const channel = doc.getElementById('channelSelect');
        const originalClipboard = Object.getOwnPropertyDescriptor(w.navigator, 'clipboard');
        const originalClipboardItem = w.ClipboardItem;
        const checks = [];
        let copiedItem;
        const assert = (condition, message) => { if (!condition) throw new Error(message); };
        const waitFor = async (predicate) => {
            const start = Date.now();
            while (!predicate()) {
                if (Date.now() - start > 10000) throw new Error('Timed out waiting for image rendering');
                await new Promise(resolve => w.setTimeout(resolve, 20));
            }
        };
        const bytes = Uint8Array.from(w.atob(PIXEL), c => c.charCodeAt(0));
        const file = name => new w.File([bytes], name, { type: 'image/png' });
        const drop = (files) => {
            const event = new w.Event('drop', { bubbles: true, cancelable: true });
            Object.defineProperty(event, 'dataTransfer', { value: { files } });
            input.dispatchEvent(event);
            assert(event.defaultPrevented, 'Image drop was not intercepted');
        };
        const reset = async (markdown, caret = markdown.length) => {
            w.ImageHandler.localImageAssets.clear();
            input.value = markdown;
            input.setSelectionRange(caret, caret);
            await w.UIController.updateOutput();
        };
        const embedded = (count) => preview.querySelectorAll('img[src^="data:image/png;base64,"]').length === count;
        const copyHtml = async () => {
            copiedItem = null;
            await w.UIController.copyPreview();
            assert(copiedItem, 'Rich HTML was not written to the clipboard');
            const blob = copiedItem.data['text/html'];
            if (typeof blob.text === 'function') return blob.text();
            return new Promise((resolve, reject) => {
                const reader = new w.FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = reject;
                reader.readAsText(blob);
            });
        };
        const record = (template, check) => checks.push({ template, check, status: 'PASS' });

        try {
            w.ClipboardItem = class ClipboardItem {
                constructor(data) { this.data = data; copiedItem = this; }
            };
            Object.defineProperty(w.navigator, 'clipboard', {
                configurable: true,
                value: { write: async () => {}, writeText: async () => {} }
            });
            channel.value = 'wechat';
            w.UIController.currentChannel = 'wechat';
            w.UIController.outputLanguage = 'zh';
            w.UIController.currentTheme = 'purple';

            for (const { id } of w.TemplateManager.list()) {
                // No persisted selection changes in the test iframe.
                w.TemplateManager.activeId = id;
                doc.getElementById('templateSelect').value = id;

                await reset('BEFORE\n\nAFTER', 'BEFORE'.length);
                drop([file('new-image.png')]);
                await waitFor(() => embedded(1));
                const newHtml = preview.innerHTML;
                assert(newHtml.indexOf('BEFORE') < newHtml.indexOf('<img'), 'New image is before the insertion point');
                assert(newHtml.indexOf('<img') < newHtml.indexOf('AFTER'), 'New image is after the insertion point');
                assert((input.value.match(/local-image:\/\//g) || []).length === 1, 'Expected one short image reference');
                assert(!input.value.includes('base64,'), 'Image data leaked into the editor');
                record(id, 'drop at current cursor → image at corresponding preview position');

                await reset('BEFORE\n\n![[figure.png]]\n\nAFTER', 0);
                const source = input.value;
                drop([file('figure.png')]);
                await waitFor(() => embedded(1));
                assert(input.value === source, 'Matching file changed the existing reference or appended a duplicate');
                assert(w.ImageHandler.getLocalImageReferenceStatus(input.value).unresolvedReferences.length === 0, 'Matching reference remains unresolved');
                const referenceHtml = preview.innerHTML;
                assert(referenceHtml.indexOf('BEFORE') < referenceHtml.indexOf('<img') && referenceHtml.indexOf('<img') < referenceHtml.indexOf('AFTER'), 'Matching image moved from its original position');
                record(id, 'drop matching file → fill existing Obsidian image reference in place');

                const copiedImage = await copyHtml();
                assert(copiedImage.includes('data:image/png;base64,'), 'Copied content lost the image data');
                assert(!copiedImage.includes('local-image://'), 'Copied content contains a page-local image reference');
                record(id, 'rich clipboard payload preserves embedded image');

                await reset('BEFORE\n\nAFTER', 'BEFORE'.length);
                const paste = new w.Event('paste', { bubbles: true, cancelable: true });
                Object.defineProperty(paste, 'clipboardData', { value: { files: [file('pasted.png')], items: [] } });
                input.dispatchEvent(paste);
                await waitFor(() => embedded(1));
                assert(paste.defaultPrevented, 'Image paste was not intercepted');
                record(id, 'paste image file → short reference and embedded preview');

                await reset('行内 $E=mc^2$。\n\n$$\\frac{1}{n}\\sum_{i=1}^{n} x_i^2$$\n\n```javascript\nconst text = "<div>";\n  console.log(text);\n\n    // keep indentation\n```');
                assert(preview.querySelectorAll('[data-mml-node="math"]').length === 2, 'Inline or display math was not rendered');
                assert(!/Math Error|MathJax not ready|MATH.*PLACEHOLDER/.test(preview.textContent), 'Math renderer returned an error or placeholder');
                const code = preview.querySelector('[data-wechat-code-block]');
                assert(code && code.querySelectorAll('br').length === 3, 'Code lost its line breaks');
                assert(code.textContent.includes('<div>'), 'Code content was interpreted as HTML');
                assert(code.innerHTML.includes('&nbsp;'), 'Code indentation was lost');
                assert(code.querySelector('[style*="color"]'), 'Syntax styles are not inline');
                record(id, 'real MathJax and highlight.js render formulas, code and indentation');

                const copiedMixed = await copyHtml();
                assert(copiedMixed.includes('data-mml-node="math"'), 'Clipboard payload lost formula SVG');
                assert(copiedMixed.includes('data-wechat-code-block'), 'Clipboard payload lost code');
                record(id, 'rich clipboard payload retains formula SVG and portable code');

                await reset('正文开头\n\n```mermaid\nflowchart LR\n A[输入文章] --> B{检查内容}\n B -->|通过| C[生成草稿]\n```\n\n```mermaid\nsequenceDiagram\n participant A as 作者\n participant B as 编辑器\n A->>B: 输入文章\n B-->>A: 返回预览\n```\n\n公式 $E=mc^2$。\n\n| 名称 | 数量 |\n| --- | --- |\n| 图表 | 2 |\n\n正文结尾');
                const diagrams = Array.from(preview.querySelectorAll('svg'))
                    .filter(svg => !svg.querySelector('[data-mml-node="math"]'));
                assert(diagrams.length === 2, 'Flowchart or sequence diagram did not render');
                assert(!preview.querySelector('foreignObject'), 'Mermaid contains HTML labels that cannot be exported safely');
                record(id, 'Mermaid renders Chinese labels as portable SVG');

                const previewBeforeCopy = preview.innerHTML;
                const copiedDiagrams = await copyHtml();
                const fragment = doc.createElement('template');
                fragment.innerHTML = copiedDiagrams;
                const diagramImages = Array.from(fragment.content.querySelectorAll('img[data-rasterized-svg="mermaid"]'));
                assert(diagramImages.length === 2, 'Clipboard must contain one PNG per Mermaid diagram');
                assert(!fragment.content.querySelector('foreignObject'), 'Editable HTML labels leaked into clipboard');
                assert(Array.from(fragment.content.querySelectorAll('svg')).every(svg => svg.querySelector('[data-mml-node="math"]')), 'Diagram SVG leaked into clipboard');
                assert(fragment.content.querySelector('[data-mml-node="math"]'), 'Copy changed the existing formula format');
                assert(fragment.content.querySelector('table'), 'Copy converted a WeChat table into an image');
                assert(fragment.content.textContent.includes('正文开头') && fragment.content.textContent.includes('正文结尾'), 'Copy lost article text');
                for (const image of diagramImages) {
                    assert(image.src.startsWith('data:image/png;base64,'), 'Diagram image is not an embedded PNG');
                    const decoded = new w.Image();
                    decoded.src = image.src;
                    await decoded.decode();
                    assert(decoded.naturalWidth > 100 && decoded.naturalHeight > 50, 'Diagram PNG has invalid dimensions');
                    const canvas = doc.createElement('canvas');
                    canvas.width = decoded.naturalWidth;
                    canvas.height = decoded.naturalHeight;
                    const context = canvas.getContext('2d');
                    context.drawImage(decoded, 0, 0);
                    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
                    assert(pixels.some((alpha, offset) => offset % 4 === 3 && alpha > 0 && pixels[offset - 1] < 230), 'Diagram PNG is blank');
                }
                assert(preview.innerHTML === previewBeforeCopy, 'Copy mutated the visible preview');
                record(id, 'WeChat clipboard contains decoded diagram PNGs and preserves text, math and tables');

                const originalWrite = w.navigator.clipboard.write;
                const originalDomCopy = w.UIController.copyRenderedPreviewToClipboard;
                let fallbackHtml = '';
                try {
                    w.navigator.clipboard.write = async () => { throw new Error('Simulated clipboard permission denial'); };
                    w.UIController.copyRenderedPreviewToClipboard = (_preview, html) => { fallbackHtml = html; return true; };
                    await w.UIController.copyPreview();
                    fragment.innerHTML = fallbackHtml;
                    assert(fragment.content.querySelectorAll('img[data-rasterized-svg="mermaid"]').length === 2, 'DOM clipboard fallback lost diagram PNGs');
                    assert(!fragment.content.querySelector('foreignObject'), 'DOM clipboard fallback leaked HTML labels');
                    record(id, 'DOM clipboard fallback uses the same diagram images');
                } finally {
                    w.navigator.clipboard.write = originalWrite;
                    w.UIController.copyRenderedPreviewToClipboard = originalDomCopy;
                }

                const originalRasterize = w.UIController.rasterizeSvgToPng;
                const originalPlainCopy = w.UIController.copyToClipboard;
                let unsafeCopyAttempted = false;
                try {
                    copiedItem = null;
                    w.UIController.rasterizeSvgToPng = async () => { throw new Error('Simulated diagram conversion failure'); };
                    w.UIController.copyRenderedPreviewToClipboard = () => { unsafeCopyAttempted = true; return true; };
                    w.UIController.copyToClipboard = async () => { unsafeCopyAttempted = true; return true; };
                    await w.UIController.copyPreview();
                    assert(!copiedItem && !unsafeCopyAttempted, 'Failed conversion copied editable labels or incomplete plain text');
                    assert(doc.getElementById('copyNotice').textContent.includes('转图片失败'), 'Failed conversion was not reported');
                    assert(preview.innerHTML === previewBeforeCopy, 'Failed conversion damaged the preview');
                    record(id, 'Diagram conversion failure stops copying and preserves the preview');
                } finally {
                    w.UIController.rasterizeSvgToPng = originalRasterize;
                    w.UIController.copyToClipboard = originalPlainCopy;
                    w.UIController.copyRenderedPreviewToClipboard = originalDomCopy;
                }
            }
            return { status: 'PASS', checks, limitation: 'Synthetic DOM events and clipboard payload checks; native pointer placement and WeChat paste rendering require a browser check.' };
        } finally {
            if (originalClipboard) Object.defineProperty(w.navigator, 'clipboard', originalClipboard);
            else delete w.navigator.clipboard;
            w.ClipboardItem = originalClipboardItem;
        }
    }

    if (typeof module !== 'undefined' && module.exports) module.exports = runWechatCoreRegression;
    if (typeof window !== 'undefined') window.runWechatCoreRegression = runWechatCoreRegression;
})();
