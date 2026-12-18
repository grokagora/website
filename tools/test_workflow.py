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

    def test_navigation(self):
        nav = self.home.split('<nav aria-label="Main"', 1)[1].split('</nav>', 1)[0]
        self.assertIn('<a href="#workflow">Grok Bot teams</a>', nav)
        self.assertIn('<span class="index">01</span>Grok Bot teams · Planned workflow', self.panel)
        sections = re.findall(r'<span class="index">([0-9]+)</span>', self.home)
        self.assertEqual(sections, [f'{n:02d}' for n in range(1, len(sections) + 1)])

    def test_native_stage_controls(self):
        self.assertIn('role="radiogroup" aria-label="Follow the planned research stages"', self.panel)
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
        overlay = re.findall(r'<img [^>]+src="/assets/cubes/diagram.webp"[^>]+>', self.panel)
        self.assertEqual(len(overlay), 1)
        self.assertIn('alt=""', overlay[0])
        self.assertIn('width="384" height="384"', overlay[0])
        for variant in ('assets', 'assets/compact'):
            path = f'{variant}/calibration.webp'
            dimensions = re.search(fr'/{path}" width="(\d+)" height="(\d+)"', self.panel)
            with Image.open(PUBLIC / path) as image:
                self.assertEqual(image.format, 'WEBP')
                self.assertEqual(image.size, tuple(map(int, dimensions.groups())))
                image.verify()

    def test_shared_illustration_effects(self):
        canvas = '<canvas class="digital-effect" aria-hidden="true"></canvas>'
        self.assertEqual(self.panel.count(canvas), 1)
        self.assertLess(self.panel.index('</picture>'), self.panel.index(canvas))
        self.assertLess(self.panel.index(canvas), self.panel.index('class="engraving"'))
        home_js = (PUBLIC / 'home.js').read_text()
        self.assertIn("distortion($('.workflow-scene canvas'), $('.workflow-scene picture img'), {alignY:.18})",
                      home_js)
        renderer = (PUBLIC / 'brand/distortion.js').read_bytes()
        self.assertIn(b'intensity: 60, pointerIntensity: 60', renderer)
        controls = (PUBLIC / 'brand/effects.html').read_text()
        for slider in ('amount', 'pointer'):
            self.assertIn(f'value="60" id="{slider}"', controls)
        version = sha256(renderer).hexdigest()[:8]
        for module in ('home.js', 'brand/scenes.js', 'brand/effects.js', 'results/shared.js'):
            self.assertIn(f'distortion.js?v={version}', (PUBLIC / module).read_text())
        scenes = sha256((PUBLIC / 'brand/scenes.js').read_bytes()).hexdigest()[:8]
        for folder in ('brand', 'docs', 'participate', 'scout', 'research/friction'):
            page = (PUBLIC / folder / 'index.html').read_text()
            self.assertIn(f'/brand/scenes.js?v={scenes}', page)
            self.assertIn('illustration"><img src="/', page)

    def test_historical_experiments(self):
        discovery = self.home.split('<section id="discovery"', 1)[1].split('</section>', 1)[0]
        self.assertEqual(re.findall(r'data-idea="([^"]+)"', discovery),
                         ['twinwm', 'robotskills', 'egoexowm', 'live-imitation'])
        for role in ('scout', 'researcher', 'tester', 'reviewer', 'marketer'):
            self.assertIn(f'data-role="{role}" href="/scout/?role={role}#twinwm"', discovery)
