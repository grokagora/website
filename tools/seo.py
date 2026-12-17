"""Build search metadata, social cards and the sitemap from published HTML."""

from dataclasses import dataclass
from hashlib import sha256
from html import escape
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import runpy
from urllib.parse import quote

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
ORIGIN = 'https://grokagora.com'
SITE = ORIGIN + '/#website'
LAB = ORIGIN + '/#organization'
LOGO = ORIGIN + '/brand/files/Grokagora-symbol.png'


@dataclass(frozen=True)
class Page:
    path: str
    title: str
    description: str
    indexable: bool
    has_robots: bool

    @property
    def url(self):
        return ORIGIN + self.path

    @property
    def name(self):
        return re.sub(r' · Grokagora(?: Docs)?$', '', self.title) if self.path != '/' else 'Grokagora'


class Head(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.titles = []
        self.description = []
        self.excluded = False
        self.has_robots = False
        self.in_title = False
        self.feed(source)
        self.close()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == 'title':
            self.in_title = True
            self.titles.append('')
        if tag == 'meta':
            field = (values.get('name') or '').lower()
            content = values.get('content') or ''
            if field == 'description':
                self.description.append(content.strip())
            if field == 'robots' and 'data-seo' not in values:
                self.has_robots = True
            if field in ('robots', 'googlebot') and re.search(r'\b(noindex|none)\b', content, re.I):
                self.excluded = True

    def handle_data(self, data):
        if self.in_title:
            self.titles[-1] += data

    def handle_endtag(self, tag):
        if tag == 'title':
            self.in_title = False


def read_page(relative, html):
    url = '/' + quote(relative.as_posix())
    if relative.name == 'index.html':
        url = url.removesuffix('index.html')
    head, end, _ = html.partition('</head>')
    if not end:
        raise ValueError(f'{url} needs a closing head tag')
    fields = Head(head)
    if len(fields.titles) != 1 or not fields.titles[0].strip():
        raise ValueError(f'{url} needs one title')
    indexable = not fields.excluded and relative.name != '404.html'
    if len(fields.description) != 1 or not fields.description[0]:
        raise ValueError(f'{url} needs one meta description')
    return Page(url, fields.titles[0].strip(), fields.description[0], indexable, fields.has_robots)


def structured_data(page, pages, image, alt):
    org = {'@type': 'Organization', '@id': LAB, 'name': 'Grokagora', 'url': ORIGIN + '/',
           'logo': LOGO, 'sameAs': ['https://github.com/grokagora', 'https://x.com/grokagora']}
    site = {'@type': 'WebSite', '@id': SITE, 'url': ORIGIN + '/', 'name': 'Grokagora',
            'publisher': {'@id': LAB}}
    kind = 'CollectionPage' if page.path in {'/research/', '/results/', '/brand/', '/scout/'} else 'WebPage'
    node = {'@type': kind, '@id': page.url + '#webpage', 'url': page.url, 'name': page.title,
            'description': page.description, 'inLanguage': 'en', 'isPartOf': {'@id': SITE},
            'primaryImageOfPage': {'@type': 'ImageObject', 'url': image, 'width': 1200, 'height': 630,
                                   'caption': alt}}
    graph = [org, site, node]
    if page.path != '/':
        trail = [p for p in pages.values() if p.indexable and p.path.endswith('/')
                 and page.path.startswith(p.path) and p.path != page.path]
        trail.sort(key=lambda p: len(p.path))
        if trail:
            node['breadcrumb'] = {'@type': 'BreadcrumbList', 'itemListElement': [
                {'@type': 'ListItem', 'position': i, 'name': p.name, 'item': p.url}
                for i, p in enumerate([*trail, page], 1)
            ]}
    if is_article(page):
        graph.append({'@type': 'Article', 'headline': page.name, 'description': page.description,
                      'mainEntityOfPage': {'@id': node['@id']}, 'author': {'@id': LAB},
                      'publisher': {'@id': LAB}, 'image': image})
    data = json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False, separators=(',', ':'))
    return data.replace('<', r'\u003c')


def is_article(page):
    return (page.path.startswith('/research/') and page.path != '/research/') or page.path == '/downloads/study.html'


def metadata(page, pages, image, alt):
    lines = [f'<link rel="canonical" href="{escape(page.url)}">']
    if page.indexable and not page.has_robots:
        lines.append('<meta name="robots" content="max-image-preview:large" data-seo>')
    elif page.path == '/404.html' and not page.has_robots:
        lines.append('<meta name="robots" content="noindex" data-seo>')
    og = {
        'site_name': 'Grokagora', 'type': 'article' if is_article(page) else 'website',
        'url': page.url, 'title': page.title, 'description': page.description,
        'image': image, 'image:type': 'image/jpeg', 'image:width': '1200', 'image:height': '630',
        'image:alt': alt,
    }
    twitter = {'card': 'summary_large_image', 'site': '@grokagora', 'title': page.title,
               'description': page.description, 'image': image, 'image:alt': alt}
    lines.extend(f'<meta property="og:{k}" content="{escape(v)}">' for k, v in og.items())
    lines.extend(f'<meta name="twitter:{k}" content="{escape(v)}">' for k, v in twitter.items())
    if page.indexable:
        data = structured_data(page, pages, image, alt)
        lines.append(f'<script type="application/ld+json" id="site-schema">{data}</script>')
    return '\n  '.join(lines)


def refresh(html, tags):
    head, body = html.split('</head>', 1)
    head = re.sub(r'[ \t]*<script type="application/ld\+json" id="site-schema">.*?</script>\n?', '', head, flags=re.S)
    # Replace legacy social tags too, including tags copied from older page templates.
    head = re.sub(r'''[ \t]*<(?:link\s+[^>]*?\brel=["']canonical["']|meta\s+[^>]*?\b(?:property|name)=["'](?:og|twitter):[^"']+["'])[^>]*>\n?''', '', head, flags=re.I)
    head = re.sub(r'[ \t]*<meta name="robots" content="[^"]+" data-seo>\n?', '', head)
    marker = re.search(r"""<meta\s+[^>]*?\bname=["']description["'][^>]*>""", head, flags=re.I)
    return head[:marker.end()] + '\n  ' + tags + head[marker.end():] + '</head>' + body


def write(file, content):
    if not file.exists() or file.read_bytes() != content:
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(content)


def build(root=PUBLIC):
    render = runpy.run_path(str(Path(__file__).with_name('social_card.py')))['render']
    files = sorted(root.rglob('*.html'))
    pages = {file: read_page(file.relative_to(root), file.read_text()) for file in files}
    for field in ('title', 'description'):
        seen = {}
        for page in pages.values():
            if not page.indexable:
                continue
            key = ' '.join(getattr(page, field).casefold().split())
            if key in seen:
                raise ValueError(f'Duplicate {field} on {page.path} and {seen[key]}')
            seen[key] = page.path

    cards = set()
    hashes = set()
    for file, page in pages.items():
        jpeg, alt = render(page.path, page.title, page.description)
        digest = sha256(jpeg).hexdigest()[:12]
        if digest in hashes or not alt.strip():
            raise ValueError(f'{page.path} needs a unique social image with alt text')
        hashes.add(digest)
        card = root / 'og' / file.relative_to(root).with_suffix('.jpg')
        cards.add(card)
        image = f"{ORIGIN}/{quote(card.relative_to(root).as_posix())}?v={digest}"
        tags = metadata(page, pages, image, alt)
        write(card, jpeg)
        write(file, refresh(file.read_text(), tags).encode())
    for stale in set((root / 'og').rglob('*.jpg')) - cards:
        stale.unlink()

    urls = sorted(p.url for p in pages.values() if p.indexable)
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    sitemap.extend(f'  <url><loc>{escape(url)}</loc></url>' for url in urls)
    write(root / 'sitemap.xml', ('\n'.join([*sitemap, '</urlset>', ''])).encode())
    print(f'{len(pages)} pages, {len(cards)} social images and {len(urls)} sitemap entries')


if __name__ == '__main__':
    build()
