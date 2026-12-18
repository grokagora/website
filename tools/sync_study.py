"""Run python3 -I tools/sync_study.py to refresh the offline study's artwork, type and controls."""

import base64
import re
from pathlib import Path

PUBLIC = Path(__file__).resolve().parents[1] / 'public'


def data_url(filename, mime):
    encoded = base64.b64encode((PUBLIC / filename).read_bytes()).decode('ascii')
    return f'data:{mime};base64,{encoded}'


def typography():
    css = (PUBLIC / 'brand.css').read_text()
    rules = re.findall(r'@font-face\s*\{[^}]+\}|:root\s*\{[^}]+\}', css)
    return re.sub(
        r"""url\(['"]?/(vendor/[\w-]+\.woff2)['"]?\)""",
        lambda m: f'url("{data_url(m[1], "font/woff2")}")',
        '\n'.join(rules),
    )


def replace(text, start, end, value):
    pos = text.index(start) + len(start)
    return text[:pos] + value + text[text.index(end, pos):]


def refresh(html):
    head, body = html.split('</head>')
    head = replace(head, '<style data-source="brand.css">', '</style>', '\n' + typography() + '\n')
    body = replace(body, '<img class="lockup" src="', '"', data_url('logo.svg', 'image/svg+xml'))
    body = replace(body, '<video id="film" poster="', '"', data_url('assets/stills/lift-wide.webp', 'image/webp'))
    for filename in ('fields.css', 'choices.css', 'media-controls.css', 'choices.js', 'media-controls.js'):
        content = (PUBLIC / filename).read_text().strip()
        tag = 'style' if filename.endswith('.css') else 'script'
        if f'</{tag}' in content.lower():
            raise ValueError(f'Cannot safely embed {filename}')
        start, end = f'<{tag} data-source="{filename}">', f'</{tag}>'
        if tag == 'style':
            head = replace(head, start, end, f'\n{content}\n')
        else:
            body = replace(body, start, end, f'\n{content}\n')
    return head + '</head>' + body


if __name__ == '__main__':
    study = PUBLIC / 'downloads' / 'study.html'
    study.write_text(refresh(study.read_text()))
