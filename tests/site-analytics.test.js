const test = require('node:test');
const assert = require('node:assert/strict');

const SiteAnalytics = require('../js/site-analytics.js');

test.beforeEach(() => {
    SiteAnalytics.resetForTests();
    global.window = { gtag: () => {} };
});

test.after(() => {
    delete global.window;
});

test('analytics strips content-like and unknown parameters', () => {
    const calls = [];
    global.window.gtag = (...argumentsList) => calls.push(argumentsList);

    const tracked = SiteAnalytics.track('copy_success', {
        channel: 'wechat',
        language: 'zh',
        copy_type: 'rich_preview',
        markdown: '# private article',
        image_url: 'data:image/png;base64,private',
        api_key: 'secret'
    });

    assert.equal(tracked, true);
    assert.deepEqual(calls, [[
        'event',
        'copy_success',
        { channel: 'wechat', language: 'zh', copy_type: 'rich_preview' }
    ]]);
});

test('unknown events are never sent', () => {
    let callCount = 0;
    global.window.gtag = () => { callCount += 1; };

    assert.equal(SiteAnalytics.track('article_content', { channel: 'wechat' }), false);
    assert.equal(callCount, 0);
});

test('once and throttled events suppress noisy repeats', () => {
    const calls = [];
    global.window.gtag = (...argumentsList) => calls.push(argumentsList);
    const realNow = Date.now;
    let now = 100000;
    Date.now = () => now;

    try {
        assert.equal(SiteAnalytics.trackOnce('markdown_entered', 'first', { channel: 'wechat' }), true);
        assert.equal(SiteAnalytics.trackOnce('markdown_entered', 'first', { channel: 'wechat' }), false);
        assert.equal(SiteAnalytics.trackThrottled('preview_generated', 'wechat', { channel: 'wechat' }, 30000), true);
        now += 1000;
        assert.equal(SiteAnalytics.trackThrottled('preview_generated', 'wechat', { channel: 'wechat' }, 30000), false);
        now += 30000;
        assert.equal(SiteAnalytics.trackThrottled('preview_generated', 'wechat', { channel: 'wechat' }, 30000), true);
    } finally {
        Date.now = realNow;
    }

    assert.equal(calls.length, 3);
});

test('AI referrals expose only known source and landing-page labels', () => {
    assert.deepEqual(SiteAnalytics.getAiReferral('https://chatgpt.com/c/private-conversation?secret=yes', 'https://lizabethli.github.io/markdown-to-wechat-converter/about/?draft=private'), {
        ai_source:'chatgpt', entry_signal:'referrer', landing_page:'about'
    });
    assert.deepEqual(SiteAnalytics.getAiReferral('', 'https://lizabethli.github.io/markdown-to-wechat-converter/wechat/?utm_source=perplexity.ai&prompt=private'), {
        ai_source:'perplexity', entry_signal:'utm', landing_page:'wechat'
    });
    for (const [host, source] of Object.entries(SiteAnalytics.aiSources)) {
        assert.equal(SiteAnalytics.getAiReferral('https://'+host+'/private', 'http://127.0.0.1:8022/index.html').ai_source, source);
    }
});

test('ordinary search, lookalike hosts, unknown tags and internal navigation are not AI referrals', () => {
    const url = 'https://lizabethli.github.io/markdown-to-wechat-converter/';
    for (const ref of ['https://google.com/search?q=private','https://bing.com/search?q=private','https://chatgpt.com.evil.example/','https://notperplexity.ai/','invalid']) {
        assert.equal(SiteAnalytics.getAiReferral(ref, url), null);
    }
    assert.equal(SiteAnalytics.getAiReferral('', url+'?utm_source=private-user-content'), null);
    assert.equal(SiteAnalytics.getAiReferral(url+'about/', url+'?utm_source=chatgpt'), null);
    assert.equal(SiteAnalytics.getAiReferral('https://chatgpt.com/', url+'private-draft'), null);
    assert.equal(SiteAnalytics.getAiReferral('https://chatgpt.com/', 'not-a-url'), null);
});

test('AI entry event is sent once without the referrer, URL or query payload', () => {
    const previousDocument = global.document;
    const calls=[];
    global.window = {gtag:(...args)=>calls.push(args),location:{href:'http://127.0.0.1:8022/?utm_source=chatgpt.com&api_key=private'}};
    global.document = {referrer:''};
    try {
        assert.equal(SiteAnalytics.trackAiReferral(), true);
        assert.equal(SiteAnalytics.trackAiReferral(), false);
        assert.deepEqual(calls,[['event','ai_referral',{ai_source:'chatgpt',entry_signal:'utm',landing_page:'converter'}]]);
        assert.doesNotMatch(JSON.stringify(calls), /private|api_key|127\.0\.0\.1/);
    } finally { global.document = previousDocument; }
});
