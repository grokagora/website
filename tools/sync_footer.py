"""Publish the same footer on the site and in both standalone documents."""

import base64
import hashlib
import re
from pathlib import Path

TOOLS = Path(__file__).resolve().parent
PUBLIC = TOOLS.parent / 'public'
STANDALONE = {'tour/index.html', 'downloads/study.html'}


def asset(name):
    version = hashlib.sha256((PUBLIC / name).read_bytes()).hexdigest()[:8]
    return f'/{name}?v={version}'


def refresh(page, html):
    footer = (TOOLS / 'footer.html').read_text().strip()
    if page.relative_to(PUBLIC).as_posix() in STANDALONE:
        css = (PUBLIC / 'footer.css').read_text().strip()
        style = f'<style data-source="footer.css">\n{css}\n</style>'
        logo = 'data:image/svg+xml;base64,' + base64.b64encode((PUBLIC / 'logo.svg').read_bytes()).decode()
        footer = footer.replace('href="/', 'href="https://grokagora.com/')
    else:
        style = f'<link rel="stylesheet" href="{asset("footer.css")}">'
        logo = asset('logo.svg')
    footer = footer.replace('src="/logo.svg"', f'src="{logo}"')
    html = re.sub(r'<link rel="stylesheet" href="/footer\.css[^"]*">\n?|<style data-source="footer\.css">.*?</style>\n?', '', html, flags=re.S)
    html = html.replace('</head>', style + '\n</head>', 1)
    if '<footer' not in html:
        return html.replace('</body>', footer + '\n</body>', 1)
    if html.count('<footer') != 1 or '<footer id="site-footer">' not in html:
        raise ValueError(f'Unexpected footer in {page.name}')
    start = html.index('<footer id="site-footer">')
    return html[:start] + footer + html[html.index('</footer>', start) + len('</footer>'):]


if __name__ == '__main__':
    for page in PUBLIC.rglob('*.html'):
        html = page.read_text()
        updated = refresh(page, html)
        if updated != html:
            page.write_text(updated)
