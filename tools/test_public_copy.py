from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

import public_copy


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
