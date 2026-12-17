from hashlib import sha256
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import unittest
from urllib.parse import urlsplit
from xml.etree import ElementTree

from PIL import Image

import seo


class Publication(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)

    def page(self, name, title, description, extra=''):
        file = self.root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(f'<html lang="en"><head><title>{title}</title>\n'
                        f'<meta name="description" content="{description}">\n'
                        f'{extra}</head><body><h1>{title}</h1></body></html>')
        return file

    def urls(self):
        tree = ElementTree.parse(self.root / 'sitemap.xml')
        return [item.text for item in tree.findall('.//{*}loc')]

    def test_new_study_updates_and_removal(self):
        self.page('index.html', 'Grokagora', 'Home')
        self.page('research/index.html', 'Research', 'Reports')
        file = self.page('research/new/index.html', 'Ice &amp; rock', 'Motion &lt;/script&gt; on ice',
                         '<meta property="og:image" content="old.jpg">\n<link rel="canonical" href="/">\n')
        seo.build(self.root)
        html = file.read_text()
        card = self.root / 'og/research/new/index.jpg'
        jpeg = card.read_bytes()
        digest = sha256(jpeg).hexdigest()[:12]
        url = seo.ORIGIN + '/research/new/'
        self.assertIn(url, self.urls())
        self.assertIn(f'<link rel="canonical" href="{url}">', html)
        self.assertEqual(html.count('rel="canonical"'), 1)
        self.assertEqual(html.count('property="og:image"'), 1)
        self.assertEqual(html.count(f'content="{seo.ORIGIN}/og/research/new/index.jpg?v={digest}"'), 2)
        self.assertIn('content="Ice &amp; rock"', html)
        self.assertIn('name="twitter:image:alt"', html)
        self.assertIn('property="og:image:alt"', html)
        self.assertIn('name="twitter:card" content="summary_large_image"', html)
        with Image.open(card) as preview:
            self.assertEqual(preview.format, 'JPEG')
            self.assertEqual(preview.size, (1200, 630))
            preview.verify()
        graph = json.loads(re.search(r'id="site-schema">(.*?)</script>', html)[1])['@graph']
        page = next(n for n in graph if n['@type'] == 'WebPage')
        self.assertEqual(page['name'], 'Ice & rock')
        self.assertEqual(page['description'], 'Motion </script> on ice')
        trail = page['breadcrumb']['itemListElement']
        self.assertEqual([item['item'] for item in trail], self.urls())
        seo.build(self.root)
        self.assertEqual(file.read_text(), html)
        file.write_text(html.replace('<title>Ice &amp; rock', '<title>Basalt'))
        seo.build(self.root)
        self.assertNotEqual(card.read_bytes(), jpeg)
        self.assertNotIn(digest, file.read_text())
        file.unlink()
        seo.build(self.root)
        self.assertNotIn(url, self.urls())
        self.assertFalse(card.exists())

    def test_robots_and_error_pages(self):
        self.page('index.html', 'Grokagora', 'Home')
        file = self.page('404.html', 'Page missing', 'Find other pages')
        hidden = self.page('draft.html', 'Archive', 'An archived study',
                           '<meta name="robots" content="noindex, follow">\n')
        seo.build(self.root)
        before = file.read_text(), hidden.read_text()
        seo.build(self.root)
        self.assertEqual(before, (file.read_text(), hidden.read_text()))
        self.assertEqual(self.urls(), [seo.ORIGIN + '/'])
        for html in before:
            self.assertIn('noindex', html)
            self.assertEqual(html.count('name="robots"'), 1)
            self.assertNotIn('site-schema', html)

    def test_incomplete_or_duplicate_copy_fails(self):
        self.page('index.html', 'Grokagora', 'Home')
        for title, description in [('', 'Intro'), ('About', ''), ('Grokagora', 'Intro'), ('About', 'Home')]:
            self.page('about.html', title, description)
            with self.assertRaises(ValueError):
                seo.build(self.root)
