from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

import public_copy


class ReserveTickerTests(TestCase):
    ticker = '<span id="reserve-symbol">$GRORA</span>'

    def test_public_display(self):
        for page, tag, section in [('index.html', 'section', 'reserve'),
                                   ('participate/index.html', 'section', 'replicate'),
                                   ('docs/index.html', 'article', 'holder-rewards')]:
            with self.subTest(page=page):
                html = f'<{tag} id="{section}">\n  <strong>2.89M {self.ticker}</strong>\n</{tag}>'
                public_copy.check_file(page, html.encode())

    def test_other_mentions_still_fail(self):
        display = f'<section id="reserve">2.89M {self.ticker}</section>'
        for mention in ('GRORA', '$GRORA', '$grora', '$GR&#79;RA', '%24GRORA', 'GR\u200bORA',
                        '<span>$GRORA</span>', self.ticker.lower(), f'<script>"{self.ticker}"</script>',
                        f'<img alt=\'{self.ticker}\'>', f'<!--{self.ticker}-->', self.ticker * 2):
            with self.subTest(mention=mention), self.assertRaises(ValueError):
                public_copy.check_file('index.html', f'<section id="reserve">{mention}</section>'.encode())
        for file in ('other.html', 'guide.md', 'reserve.js', 'docs/index.html', 'index.html#GRORA'):
            with self.subTest(file=file), self.assertRaises(ValueError):
                public_copy.check_file(file, display.encode())
        for html in (display + '$GRORA', self.ticker, display.replace('reserve"', 'other"')):
            with self.subTest(html=html), self.assertRaises(ValueError):
                public_copy.check_file('index.html', html.encode())

    def test_other_protected_terms(self):
        text = f'<section id="reserve">{self.ticker} Demo</section>'
        with patch.object(public_copy, 'PRIVATE', public_copy.PRIVATE | {sha256(b'demo').hexdigest()}):
            with self.assertRaises(ValueError):
                public_copy.check_file('index.html', text.encode())

    def test_archived_page(self):
        with TemporaryDirectory() as folder:
            with ZipFile(Path(folder) / 'kit.zip', 'w') as archive:
                archive.writestr('index.html', f'<section id="reserve">{self.ticker}</section>')
            with self.assertRaises(ValueError):
                public_copy.check_release(Path(folder))


@patch.object(public_copy, 'PRIVATE', {sha256(b'demo').hexdigest()})
class PublicCopyTests(TestCase):
    def test_encoded_mentions(self):
        for text in ('$demo', 'DeMo', '#demo', 'D&#69;mo', 'de%254do', 'de\u200bmo', 'ＤＥＭＯ',
                     r'\u0044emo', 'href="/DEMO/"', 'test_demo.jpg'):
            with self.subTest(text=text), self.assertRaises(ValueError):
                public_copy.check_text('fixture', text)

    def test_code_and_media(self):
        public_copy.check_file('a.html', b'<img src="data:image/png;base64,abc+demo/abc">demonstration')
        with self.assertRaises(ValueError):
            public_copy.check_file('a.html', b'<img src="data:image/png;base64,AA==" alt="demo">')

    def test_archived_text(self):
        with TemporaryDirectory() as folder:
            with ZipFile(Path(folder) / 'kit.zip', 'w') as archive:
                archive.writestr('guide.md', 'Internal $DEMO')
            with self.assertRaises(ValueError):
                public_copy.check_release(Path(folder))
