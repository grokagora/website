import base64
import json
from pathlib import Path
import re
import shutil
import tempfile
import unittest
from zipfile import ZipFile

import online

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
PAGES = {'replay': 'tour/index.html', 'study': 'downloads/study.html'}


class WebEditions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(temp.cleanup)
        cls.site = Path(temp.name)
        for pattern in (*PAGES.values(), 'logo.svg', 'mark.svg', 'vendor/*.woff2', 'assets/*.webp', 'assets/stills/*.webp', 'assets/motion/*.webp'):
            for path in PUBLIC.glob(pattern):
                target = cls.site / path.relative_to(PUBLIC)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(path, target)
        online.build(cls.site)

    def test_untouched_standalone_downloads(self):
        for name, page in PAGES.items():
            with self.subTest(page=page):
                body = (self.site / page).read_text()
                self.assertLess(len(body.encode()), 500_000)
                archive = f'downloads/grokagora-{name}.zip'
                self.assertIn(f'href="/{archive}" download', body)
                with ZipFile(self.site / archive) as bundle:
                    self.assertEqual(bundle.namelist(), [f'grokagora-{name}.html'])
                    self.assertEqual(bundle.read(f'grokagora-{name}.html'), (PUBLIC / page).read_bytes())

    def test_scene_assets(self):
        html = (self.site / PAGES['replay']).read_text()
        self.assertIn("default-src 'none'", html)
        self.assertIn("font-src 'self'; img-src 'self' blob:; connect-src 'self'", html)
        paintings = json.loads(html.split('const paintings=', 1)[1].split(';\n', 1)[0])
        self.assertIn('replay', paintings)
        self.assertIn('gold-cube', paintings)
        for scene, path in paintings.items():
            folder = 'assets' if scene in ('gold-cube', 'replay') else 'assets/motion'
            self.assertEqual(path, f'/{folder}/{scene}.webp')
        self.assertNotIn(';base64,', html)

    def test_recordings_and_results(self):
        def data(html):
            return json.loads(html.split('const data=', 1)[1].split(';\n', 1)[0])

        original = (PUBLIC / PAGES['study']).read_text()
        html = (self.site / PAGES['study']).read_text()
        self.assertIn('film.src=item().media[id+type]', html)
        self.assertIn('preload="metadata"', html)
        self.assertNotIn(';base64,', html)
        self.assertIn('poster="/assets/compact/lift-wide.webp"', html)
        study = data(html)
        for case in study['cases'].values():
            for key, path in case['media'].items():
                self.assertRegex(path, r'^/downloads/study-media/[0-9a-f]{16}\.mp4$')
                clip = (self.site / path[1:]).read_bytes()
                case['media'][key] = base64.b64encode(clip).decode()
        self.assertEqual(study, data(original))
        csv = re.search(r'data:text/csv;base64,([^"]+)', original)[1]
        self.assertEqual((self.site / 'downloads/study-media/outcomes.csv').read_bytes(), base64.b64decode(csv))
