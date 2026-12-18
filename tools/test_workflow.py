from hashlib import sha256
import re
import unittest

from PIL import Image

from check_workflow import PUBLIC, verify


class Workflow(unittest.TestCase):
    home = (PUBLIC / 'index.html').read_text()
    panel = home.split('<section id="workflow"', 1)[1].split('</section>', 1)[0]

    def test_recorded_example(self):
        verify(self.home)
        for before, after in (
            ('Planned workflow', 'Live workflow'),
            ('>Researcher</strong>', '>Scout</strong>'),
            ('<td>2/4</td>', '<td>3/4</td>'),
            ('<td>4/4</td><td>0</td>', '<td>4/4</td><td>1</td>'),
            ('/research/trials.csv', '/research/unverified.csv'),
            ('/scout/?trials=1#twinwm', '/scout/#twinwm'),
        ):
            with self.subTest(change=after), self.assertRaises(ValueError):
                verify(self.home.replace(before, after))
        with self.assertRaisesRegex(ValueError, 'GitHub workflow record'):
            verify(self.home, {'status': 'Planned workflow'})

    def test_native_stage_controls(self):
        styles = (PUBLIC / 'home.css').read_bytes()
        self.assertIn(f'/home.css?v={sha256(styles).hexdigest()[:8]}', self.home)
        steps = self.panel.split('<input type="radio" name="stage" ')[1:]
        names = ['find', 'design', 'run', 'verify', 'explain']
        for name, step in zip(names, steps, strict=True):
            control = step.split('>', 1)[0]
            self.assertIn(f'id="{name}" aria-describedby="{name}-note"', control)
            self.assertEqual('checked' in control, name == 'find')
            self.assertIn(f'<label for="{name}">', step)
            self.assertIn(f'<p id="{name}-note">', step)
            self.assertEqual(step.count('<a class="inline" href='), 1)
            self.assertIn(f'#{name}:checked', styles.decode())

    def test_panorama(self):
        self.assertRegex(self.panel, r'<img [^>]+loading="lazy" [^>]+alt="[^"]+"')
        for variant in ('assets', 'assets/compact'):
            path = f'{variant}/calibration.webp'
            dimensions = re.search(fr'/{path}" width="(\d+)" height="(\d+)"', self.panel)
            with Image.open(PUBLIC / path) as image:
                self.assertEqual(image.format, 'WEBP')
                self.assertEqual(image.size, tuple(map(int, dimensions.groups())))
                image.verify()

    def test_historical_experiments(self):
        discovery = self.home.split('<section id="discovery"', 1)[1].split('</section>', 1)[0]
        self.assertEqual(re.findall(r'data-idea="([^"]+)"', discovery),
                         ['twinwm', 'robotskills', 'egoexowm', 'live-imitation'])
        for role in ('scout', 'researcher', 'tester', 'reviewer', 'marketer'):
            self.assertIn(f'data-role="{role}" href="/scout/?role={role}#twinwm"', discovery)
