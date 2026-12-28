const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.join(__dirname, '..');
const base = 'https://lizabethli.github.io/markdown-to-wechat-converter/';
const pages = ['', 'about/', 'wechat/', 'wechat/obsidian/', 'wechat/math-mermaid/', 'substack/', 'linkedin/', 'x-article-thread/'];
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('discovery outputs are reproducible from the visible public HTML', () => {
    assert.match(execFileSync('python3', ['scripts/build-discovery.py', '--check'], {cwd:root, encoding:'utf8'}), /0 changed file/);
});

test('every canonical page has machine-readable and navigable public descriptions', () => {
    const llms = read('llms.txt');
    const sitemap = read('sitemap.xml');
    const full = read('llms-full.txt');
    for (const page of pages) {
        const html = read(page + 'index.html');
        const json = JSON.parse(html.match(/<script[^>]+type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)[1]);
        const webPage = json['@graph'].find(item => ['WebPage','AboutPage'].includes(item['@type']));
        assert.equal(webPage.url, base + page);
        assert.equal(webPage['@id'], base + page + '#webpage');
        assert(html.includes(`rel="canonical" href="${base}${page}"`));
        assert(html.includes(`rel="alternate" type="text/markdown" href="${base}${page}index.md"`));
        assert(llms.includes(base + page + 'index.md'));
        assert(sitemap.includes(`<loc>${base}${page}</loc>`));
        assert(full.includes(read(page + 'index.md').trim()));
        assert.doesNotMatch(html, /content="[^"\n]*(?:noindex|nosnippet)/);
        if (page) {
            const faq = json['@graph'].find(item=>item['@type']==='FAQPage');
            assert(faq.mainEntity.length >= 5);
            assert.match(html, /id="faq"/);
            for (const question of faq.mainEntity) {
                assert(html.includes(question.name), 'Invisible question: '+question.name);
                assert(html.includes(question.acceptedAnswer.text), 'Invisible answer: '+question.name);
            }
            assert(html.includes('site-analytics.js?v=20261201-ai-referrals'));
        }
    }
    assert(fs.existsSync(path.join(root, '.nojekyll')));
});

test('public Markdown links stay within existing canonical resources', () => {
    for (const file of ['llms.txt', ...pages.map(p=>p+'index.md')]) {
        for (const match of read(file).matchAll(/\]\((https:\/\/[^)]+)\)/g)) {
            const url = new URL(match[1]);
            if (!url.href.startsWith(base)) continue;
            let target = decodeURIComponent(url.pathname.slice(new URL(base).pathname.length));
            if (!target || target.endsWith('/')) target += 'index.html';
            assert(fs.existsSync(path.join(root, target)), `${file}: missing ${target}`);
            if (url.hash && target.endsWith('.html')) assert(read(target).includes(`id="${url.hash.slice(1)}"`), `${file}: broken anchor ${url.hash}`);
        }
    }
});

const indexNowKey = '03aed373ab1dd83cd5e5a640b32e1ee9';
const googleVerificationFile = 'googlebb405e70982fcc02.html';

test('Google Search Console verification file is deployable', () => {
    assert.equal(read(googleVerificationFile).trim(), `google-site-verification: ${googleVerificationFile}`);
});

test('IndexNow submission is scoped to canonical project URLs', () => {
    assert.equal(read(`${indexNowKey}.txt`).trim(), indexNowKey);
    const payload = JSON.parse(execFileSync('python3', ['scripts/submit-indexnow.py', '--dry-run'], {cwd:root, encoding:'utf8'}));
    assert.equal(payload.host, 'lizabethli.github.io');
    assert.equal(payload.key, indexNowKey);
    assert.equal(payload.keyLocation, `${base}${indexNowKey}.txt`);
    assert.deepEqual(payload.urlList, pages.map(page => base + page));
});
