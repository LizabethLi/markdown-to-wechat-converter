// GA4 产品事件的隐私保护封装。只允许非内容型参数进入分析系统。
const SiteAnalytics = {
    allowedEvents: new Set([
        'example_loaded',
        'markdown_entered',
        'channel_selected',
        'preview_generated',
        'copy_success',
        'copy_failed',
        'translation_completed',
        'x_thread_generated',
        'github_clicked',
        'ai_referral'
    ]),

    allowedParameters: new Set([
        'channel',
        'language',
        'template',
        'copy_type',
        'error_type',
        'ai_source',
        'entry_signal',
        'landing_page'
    ]),

    onceKeys: new Set(),
    throttleTimestamps: new Map(),

    // Best-effort click attribution, not evidence of AI crawling or citations.
    // Never emit a raw referrer, URL, query string, or free-form UTM value.
    aiSources: {
        'chatgpt.com': 'chatgpt', 'chat.openai.com': 'chatgpt',
        'perplexity.ai': 'perplexity', 'claude.ai': 'claude',
        'gemini.google.com': 'gemini', 'copilot.microsoft.com': 'copilot'
    },

    getAiReferral: function(referrer, href) {
        let destination;
        try { destination = new URL(href); } catch (_) { return null; }
        let source = '';
        let signal = '';
        if (referrer) {
            try {
                const origin = new URL(referrer);
                if (origin.origin === destination.origin) return null;
                if (!['https:', 'http:'].includes(origin.protocol)) return null;
                const entry = Object.entries(this.aiSources).find(([host]) => origin.hostname === host || origin.hostname.endsWith('.' + host));
                if (entry) { source = entry[1]; signal = 'referrer'; }
            } catch (_) { /* Unknown or omitted referrers do not get classified. */ }
        }
        if (!source) {
            const tag = (destination.searchParams.get('utm_source') || '').toLowerCase();
            const aliases = { chatgpt: 'chatgpt', perplexity: 'perplexity', claude: 'claude', gemini: 'gemini', copilot: 'copilot', ...this.aiSources };
            if (Object.prototype.hasOwnProperty.call(aliases, tag)) { source = aliases[tag]; signal = 'utm'; }
        }
        if (!source) return null;
        const pathname = destination.pathname.replace(/^\/markdown-to-wechat-converter(?=\/|$)/, '') || '/';
        const normalized = pathname.replace(/index\.html$/, '').replace(/\/$/, '') || '/';
        const pages = { '/': 'converter', '/about': 'about', '/wechat': 'wechat', '/substack': 'substack', '/linkedin': 'linkedin', '/x-article-thread': 'x' };
        if (!Object.prototype.hasOwnProperty.call(pages, normalized)) return null;
        return { ai_source: source, entry_signal: signal, landing_page: pages[normalized] };
    },

    trackAiReferral: function() {
        if (typeof window === 'undefined' || typeof document === 'undefined' || !window.location) return false;
        const parameters = this.getAiReferral(document.referrer, window.location.href);
        return parameters ? this.trackOnce('ai_referral', 'entry', parameters) : false;
    },

    sanitizeParameters: function(parameters = {}) {
        return Object.entries(parameters).reduce((safe, [key, value]) => {
            if (!this.allowedParameters.has(key) || value === undefined || value === null) {
                return safe;
            }
            const normalized = String(value).trim().slice(0, 80);
            if (normalized) safe[key] = normalized;
            return safe;
        }, {});
    },

    track: function(eventName, parameters = {}) {
        if (!this.allowedEvents.has(eventName)) return false;
        if (typeof window === 'undefined' || typeof window.gtag !== 'function') return false;
        window.gtag('event', eventName, this.sanitizeParameters(parameters));
        return true;
    },

    trackOnce: function(eventName, key, parameters = {}) {
        const onceKey = `${eventName}:${key || 'default'}`;
        if (this.onceKeys.has(onceKey)) return false;
        const tracked = this.track(eventName, parameters);
        if (tracked) this.onceKeys.add(onceKey);
        return tracked;
    },

    trackThrottled: function(eventName, key, parameters = {}, intervalMs = 30000) {
        const throttleKey = `${eventName}:${key || 'default'}`;
        const now = Date.now();
        const lastTrackedAt = this.throttleTimestamps.get(throttleKey) || 0;
        if (now - lastTrackedAt < intervalMs) return false;
        const tracked = this.track(eventName, parameters);
        if (tracked) this.throttleTimestamps.set(throttleKey, now);
        return tracked;
    },

    resetForTests: function() {
        this.onceKeys.clear();
        this.throttleTimestamps.clear();
    }
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = SiteAnalytics;
}

if (typeof window !== 'undefined') {
    window.SiteAnalytics = SiteAnalytics;
    SiteAnalytics.trackAiReferral();
}
