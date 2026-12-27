#!/usr/bin/env python3
"""Generate static discovery documents from the public HTML, with no dependencies.

Run with --check in validation to catch stale Markdown, FAQ data, or sitemap URLs.
Edit visible HTML first; FAQ answers have a single source of truth.
"""
import argparse
import json
import re
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://lizabethli.github.io/markdown-to-wechat-converter/'
PAGES = ['', 'about/', 'wechat/', 'wechat/obsidian/', 'wechat/math-mermaid/', 'substack/', 'linkedin/', 'x-article-thread/']
# Change only when the corresponding public content changes, not on every build.
LASTMOD = {page: '2026-12-01' for page in PAGES}
LASTMOD.update({'wechat/': '2026-12-27', 'wechat/obsidian/': '2026-12-06', 'wechat/math-mermaid/': '2026-12-27'})
JSON_LD = re.compile(r'<script\b[^>]*type=["\']application/ld\+json["\'][^>]*>.*?</script>', re.S)
VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'}


@dataclass
class Element:
    tag: str
    attrs: dict = field(default_factory=dict)
    children: list = field(default_factory=list)

    def all(self, tag=None, **attrs):
        result = []
        if (tag is None or self.tag == tag) and all(self.attrs.get(k) == v for k, v in attrs.items()):
            result.append(self)
        for child in self.children:
            if isinstance(child, Element):
                result.extend(child.all(tag, **attrs))
        return result

    def text(self):
        return ''.join(child.text() if isinstance(child, Element) else child for child in self.children)


class Document(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.root = Element('document')
        self.stack = [self.root]
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        node = Element(tag, dict(attrs))
        self.stack[-1].children.append(node)
        if tag not in VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for i in range(len(self.stack) - 1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                break

    def handle_data(self, text):
        self.stack[-1].children.append(text)


def clean(text):
    return re.sub(r'\s+', ' ', text).strip()


def markdown(node, url):
    if isinstance(node, str):
        return re.sub(r'\s+', ' ', node)
    tag = node.tag
    if tag in {'script', 'style', 'nav', 'button'}:
        return ''
    if tag == 'pre':
        return '\n\n```\n' + node.text().strip() + '\n```\n\n'
    if tag == 'table':
        rows = [[clean(''.join(markdown(c, url) for c in cell.children)).replace('|', '\\|')
                 for cell in row.children if isinstance(cell, Element) and cell.tag in {'th', 'td'}]
                for row in node.all('tr')]
        lines = ['| ' + ' | '.join(row) + ' |' for row in rows]
        if rows:
            lines.insert(1, '| ' + ' | '.join('---' for _ in rows[0]) + ' |')
        return '\n\n' + '\n'.join(lines) + '\n\n'
    value = ''.join(markdown(child, url) for child in node.children)
    if tag in {'h1', 'h2', 'h3', 'h4', 'h5', 'h6'}:
        return '\n\n' + '#' * int(tag[1]) + ' ' + clean(value) + '\n\n'
    if tag == 'summary':
        return '\n\n### ' + clean(value) + '\n\n'
    if tag == 'a':
        href = node.attrs.get('href', '')
        return f'[{clean(value)}]({urljoin(url, href)})' if href else value
    if tag in {'strong', 'b'}:
        return '**' + value.strip() + '**'
    if tag == 'code':
        return '`' + node.text() + '`'
    if tag == 'li':
        return '\n- ' + clean(value) + '\n'
    if tag == 'dt':
        return '\n\n**' + clean(value) + '**: '
    if tag == 'dd':
        return value.strip() + '\n'
    if tag in {'p', 'section', 'article', 'aside', 'details', 'div', 'ul', 'ol', 'dl'}:
        return '\n\n' + value.strip() + '\n\n'
    if tag == 'br':
        return '\n'
    return value


def faq_items(doc):
    groups = [node for node in doc.all() if 'faq-list' in node.attrs.get('class', '').split()]
    result = []
    for group in groups:
        for item in group.all('details'):
            question = item.all('summary')
            paragraphs = item.all('p')
            if len(question) != 1 or not paragraphs:
                raise ValueError('Each public FAQ requires one question and an answer paragraph')
            result.append({'@type': 'Question', 'name': clean(question[0].text()),
                           'acceptedAnswer': {'@type': 'Answer', 'text': ' '.join(clean(p.text()) for p in paragraphs)}})
    return result


def build():
    home = (ROOT / 'index.html').read_text()
    original = json.loads(re.search(r'>(.*?)</script>', JSON_LD.search(home).group(), re.S).group(1))
    app = next(item for item in original.get('@graph', [original]) if item.get('@type') == 'SoftwareApplication')
    app.pop('@context', None)
    app.update({'@id': BASE + '#software', 'inLanguage': ['zh-CN', 'en'],
                'isAccessibleForFree': True, 'author': {'@id': BASE + '#author'}})
    outputs = {}
    entries = []
    for page in PAGES:
        path = ROOT / page / 'index.html'
        html = path.read_text()
        doc = Document(html).root
        url = BASE + page
        canonical = doc.all('link', rel='canonical')
        if len(canonical) != 1 or canonical[0].attrs.get('href') != url:
            raise ValueError(f'Unexpected canonical URL in {path}')
        title = clean(doc.all('h1')[0].text())
        description = doc.all('meta', name='description')[0].attrs['content']
        language = doc.all('html')[0].attrs['lang']
        questions = faq_items(doc)
        web_page = {'@type': 'AboutPage' if page == 'about/' else 'WebPage', '@id': url + '#webpage',
                    'url': url, 'name': title, 'description': description, 'inLanguage': language,
                    'dateModified': LASTMOD[page], 'isPartOf': {'@id': BASE + '#website'},
                    'about': {'@id': BASE + '#software'}}
        graph = [web_page]
        if not page:
            app['description'] = description
            web_page['mainEntity'] = {'@id': BASE + '#software'}
            graph += [app, {'@type': 'WebSite', '@id': BASE + '#website', 'url': BASE,
                            'name': 'Markdown Publishing Toolkit', 'inLanguage': ['zh-CN', 'en'],
                            'publisher': {'@id': BASE + '#author'}},
                      {'@type': 'Person', '@id': BASE + '#author', 'name': 'Lizabeth Li',
                       'url': 'https://github.com/LizabethLi'}]
        else:
            web_page['breadcrumb'] = {'@id': url + '#breadcrumb'}
            graph.append({'@type': 'BreadcrumbList', '@id': url + '#breadcrumb', 'itemListElement': [
                {'@type': 'ListItem', 'position': 1, 'name': 'Markdown Publishing Toolkit', 'item': BASE},
                {'@type': 'ListItem', 'position': 2, 'name': title, 'item': url}]})
        if questions:
            web_page['hasPart'] = {'@id': url + '#faq'}
            graph.append({'@type': 'FAQPage', '@id': url + '#faq', 'url': url + '#faq',
                          'inLanguage': language, 'isPartOf': {'@id': url + '#webpage'}, 'mainEntity': questions})
        data = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, indent=2).replace('<', '\\u003c')
        block = '<script type="application/ld+json" id="site-structured-data">\n' + data + '\n    </script>'
        if JSON_LD.search(html):
            html = JSON_LD.sub(lambda _: block, html)
        else:
            html = html.replace('</head>', '    ' + block + '\n</head>')
        # These links are a discoverable supplement, not an indexing guarantee.
        html = re.sub(r'\s*<link\b[^>]+data-discovery-link[^>]*>', '', html)
        links = f'    <link rel="alternate" type="text/markdown" href="{url}index.md" data-discovery-link>\n'
        links += f'    <link rel="describedby" href="{BASE}llms.txt" data-discovery-link>\n'
        html = re.sub(r'\s*</head>', '\n' + links + '</head>', html, count=1)
        outputs[path] = html
        if page:
            content = markdown(doc.all('main')[0], url)
        else:
            content = f'# {title}\n\n{description}\n\n'
            content += '\n\n## 功能、费用与隐私\n\n[查看官方产品说明](' + BASE + 'about/)\n'
            content += '\n\n## 渠道指南\n\n' + '\n'.join(f'- [{p.strip("/")}]({BASE}{p})' for p in PAGES[2:])
        content = re.sub(r'\n[ \t]+', '\n', content)
        content = re.sub(r'[ \t]+(?=\n)', '', content)
        content = re.sub(r'\n{3,}', '\n\n', content).strip() + '\n'
        content = f'<!-- Generated from {url}; edit the public HTML and run scripts/build-discovery.py. -->\n\n' + content
        outputs[ROOT / page / 'index.md'] = content
        entries.append((page, title, description, content))
    llms = '# Markdown Publishing Toolkit\n\n'
    llms += '> 免费浏览器 Markdown 排版工具 / A free browser-based Markdown formatter for WeChat, Substack, LinkedIn Articles, and X Articles / threads.\n\n'
    llms += '维护者 / Maintainer: Lizabeth Li. 原名 / Former name: Markdown to WeChat Converter.\n\n'
    llms += 'Local formatting needs no account or AI key. Optional translation and AI generation use the user’s own OpenRouter key and may incur provider charges. Users review, copy, and publish themselves.\n\n'
    llms += '## Product and publishing guides\n\n'
    llms += '\n'.join(f'- [{title}]({BASE}{page}index.md): {description}' for page, title, description, _ in entries)
    llms += '\n\n## Source and complete reference\n\n'
    llms += f'- [GitHub](https://github.com/LizabethLi/markdown-to-wechat-converter): Source and issue reporting.\n- [Complete reference]({BASE}llms-full.txt): Combined Markdown copies of the public product and channel pages.\n'
    outputs[ROOT / 'llms.txt'] = llms
    outputs[ROOT / 'llms-full.txt'] = '# Markdown Publishing Toolkit — complete public reference\n\n' + '\n\n---\n\n'.join(content for _, _, _, content in entries)
    locations = '\n'.join(f'  <url><loc>{BASE}{page}</loc><lastmod>{LASTMOD[page]}</lastmod></url>' for page in PAGES)
    outputs[ROOT / 'sitemap.xml'] = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + locations + '\n</urlset>\n'
    return outputs


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    stale = []
    for path, value in build().items():
        if path.exists() and path.read_text() == value:
            continue
        stale.append(str(path.relative_to(ROOT)))
        if not args.check:
            path.write_text(value)
    if args.check and stale:
        print('Stale discovery files: ' + ', '.join(stale))
        return 1
    print(('Checked' if args.check else 'Updated') + f' discovery documents; {len(stale)} changed file(s).')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
