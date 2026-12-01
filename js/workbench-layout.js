// Resizable editor/preview panes. Only the preferred proportion is persisted.
const WorkbenchLayout = {
    storageKey: 'wechat-workbench-split',
    preferredRatio: 0.5,
    ratio: 0.5,
    drag: null,

    init() {
        if (this.initialized) return;
        this.workspace = document.getElementById('workbench');
        this.separator = document.getElementById('paneSplitter');
        if (!this.workspace || !this.separator) return;
        this.initialized = true;
        try {
            const saved = Number(localStorage.getItem(this.storageKey));
            if (Number.isFinite(saved) && saved > 0 && saved < 1) this.preferredRatio = saved;
        } catch (_) { /* Resizing still works when browser storage is unavailable. */ }

        this.separator.addEventListener('pointerdown', event => this.startDrag(event));
        this.separator.addEventListener('pointermove', event => this.moveDrag(event));
        this.separator.addEventListener('pointerup', event => this.finishDrag(true, event.pointerId));
        this.separator.addEventListener('pointercancel', event => this.finishDrag(false, event.pointerId));
        this.separator.addEventListener('lostpointercapture', event => this.finishDrag(false, event.pointerId));
        this.separator.addEventListener('dblclick', () => this.setRatio(0.5, true));
        this.separator.addEventListener('keydown', event => this.handleKey(event));
        window.addEventListener('blur', () => this.finishDrag(false));
        this.observer = new ResizeObserver(() => {
            if (this.isStacked()) this.finishDrag(false);
            this.setRatio(this.preferredRatio);
            this.syncToolbarHeight();
        });
        this.observer.observe(this.workspace);
        this.editorToolbar = document.querySelector('#editorPane > .panel-header');
        this.previewToolbar = document.querySelector('#previewPane .panel-header');
        this.toolbarObserver = new ResizeObserver(() => this.syncToolbarHeight());
        // Observe the content, so a previous minimum height cannot prevent
        // the toolbars from shrinking back when their controls fit on one row.
        for (const toolbar of [this.editorToolbar, this.previewToolbar]) {
            if (toolbar) for (const child of toolbar.children) this.toolbarObserver.observe(child);
        }
        this.setRatio(this.preferredRatio);
        this.syncToolbarHeight();
    },

    syncToolbarHeight() {
        if (!this.editorToolbar) return;
        if (this.isStacked()) {
            this.workspace.style.removeProperty('--workbench-toolbar-height');
        } else {
            const heights = [this.editorToolbar, this.previewToolbar].filter(Boolean).map(toolbar => {
                const style = getComputedStyle(toolbar);
                const content = Math.max(0, ...[...toolbar.children].map(child => child.getBoundingClientRect().height));
                return content + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
                    + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
            });
            this.workspace.style.setProperty('--workbench-toolbar-height', `${Math.max(64, ...heights)}px`);
        }
    },

    isStacked() {
        return window.matchMedia('(max-width: 768px)').matches;
    },

    bounds() {
        const width = Math.max(1, this.workspace.clientWidth - 1);
        const minimum = Math.min(0.5, 280 / width);
        return {width, minimum, maximum: 1 - minimum};
    },

    setRatio(value, persist = false) {
        if (this.isStacked()) return;
        const {minimum, maximum} = this.bounds();
        this.ratio = Math.max(minimum, Math.min(maximum, value));
        this.workspace.style.setProperty('--editor-pane-fr', `${this.ratio}fr`);
        this.workspace.style.setProperty('--preview-pane-fr', `${1 - this.ratio}fr`);
        const percent = Math.round(this.ratio * 100);
        this.separator.setAttribute('aria-valuemin', Math.round(minimum * 100));
        this.separator.setAttribute('aria-valuemax', Math.round(maximum * 100));
        this.separator.setAttribute('aria-valuenow', percent);
        this.separator.setAttribute('aria-valuetext', `编辑区 ${percent}%，预览区 ${100 - percent}%`);
        if (persist) {
            this.preferredRatio = this.ratio;
            try { localStorage.setItem(this.storageKey, String(this.ratio)); } catch (_) {}
        }
    },

    startDrag(event) {
        if (this.isStacked() || event.button !== 0 || event.isPrimary === false || this.drag) return;
        event.preventDefault();
        this.drag = {id:event.pointerId, x:event.clientX, width:this.ratio * this.bounds().width, ratio:this.ratio};
        this.separator.focus({preventScroll:true});
        this.separator.setPointerCapture(event.pointerId);
        this.separator.classList.add('is-dragging');
        document.body.classList.add('is-resizing-panes');
        if (typeof UIController !== 'undefined') UIController.setThemePanelOpen(false);
    },

    moveDrag(event) {
        if (!this.drag || event.pointerId !== this.drag.id) return;
        this.setRatio((this.drag.width + event.clientX - this.drag.x) / this.bounds().width);
    },

    finishDrag(commit, pointerId) {
        if (!this.drag || (pointerId !== undefined && this.drag.id !== pointerId)) return;
        const drag = this.drag;
        this.drag = null;
        this.setRatio(commit ? this.ratio : drag.ratio, commit);
        this.separator.classList.remove('is-dragging');
        document.body.classList.remove('is-resizing-panes');
        if (this.separator.hasPointerCapture(drag.id)) this.separator.releasePointerCapture(drag.id);
    },

    handleKey(event) {
        if (this.isStacked()) return;
        if (event.key === 'Escape' && this.drag) {
            event.preventDefault();
            this.finishDrag(false);
            return;
        }
        if (this.drag) return;
        const {minimum, maximum} = this.bounds();
        const step = event.shiftKey ? 0.1 : 0.02;
        const values = {ArrowLeft:this.ratio-step, ArrowRight:this.ratio+step, Home:minimum, End:maximum, Enter:0.5};
        if (!Object.prototype.hasOwnProperty.call(values, event.key)) return;
        event.preventDefault();
        this.setRatio(values[event.key], true);
    }
};

if (typeof module !== 'undefined' && module.exports) module.exports = WorkbenchLayout;
if (typeof window !== 'undefined') window.WorkbenchLayout = WorkbenchLayout;
