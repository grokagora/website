import csv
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

    def test_link_previews_use_the_study_comparisons(self):
        friction = self.page('research/friction/index.html', 'One lift, two outcomes', 'Robot trial')
        locate = self.page('research/apollo/locate/index.html', 'Apollo locations', 'Eclipse timing')
        seo.build(self.root)

        with (seo.PUBLIC / 'research/friction/summary.csv').open() as stream:
            rows = [r for r in csv.DictReader(stream)
                    if r['grip_mu'] == '0.5' and r['force_n'] == '150' and float(r['grasp_ms']) == 400
                    and r['step_ms'] == '2' and r['impratio'] == '1' and r['source'] == 'live']
        for cone in ('pyramidal', 'elliptic'):
            subset = [r for r in rows if r['cone'] == cone]
            total = sum(int(r['n']) for r in subset)
            clean = sum(int(r['clean']) for r in subset)
            self.assertEqual(total, 192)
            self.assertIn(f'{cone} friction gave {clean} of {total}', friction.read_text().lower())
        self.assertIn('Apollo 15 location error with a one-minute clock correction', locate.read_text())
        self.assertIn('All five eclipses gave 77 km. Omitting November 1974 gave 161 km. '
                      'Omitting November 1975 gave 23 km.', locate.read_text())

        # The legacy study thumbnails were also attached to the original posts.
        for file, old_version in [(friction, 'be804a31f321'), (locate, '14089c731a2f')]:
            path = file.relative_to(self.root)
            card = Path('og') / path.with_suffix('.jpg')
            jpeg = (self.root / card).read_bytes()
            version = sha256(jpeg).hexdigest()[:12]
            self.assertNotEqual(version, old_version)
            image = f'{seo.ORIGIN}/{card.as_posix()}?v={version}'
            html = file.read_text()
            self.assertIn(f'property="og:image" content="{image}"', html)
            self.assertIn(f'name="twitter:image" content="{image}"', html)
            alt = re.search(r'property="og:image:alt" content="([^"]+)"', html)[1]
            self.assertIn(f'name="twitter:image:alt" content="{alt}"', html)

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
