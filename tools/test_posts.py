import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

import posts


class PostTests(unittest.TestCase):
    def setUp(self):
        self.items = posts.build()
        self.studies = self.items['studies']
        self.suites = json.loads((posts.ROOT / 'leaderboard.json').read_bytes())['suites']
        self.record = json.loads((posts.ROOT / 'rehearsal.json').read_bytes())

    def test_published_manifest(self):
        self.assertEqual(self.items, json.loads(posts.MANIFEST.read_bytes()))
        self.assertEqual(self.items['version'], 1)
        self.assertEqual(self.studies.keys(), {'holdout', 'stress', 'bypass'})
        for post in [*self.studies.values(), self.items['replay']]:
            self.assertIn('simulation', post['text'])
            self.assertEqual(post['text'].count('https://'), 1)
            self.assertTrue(post['text'].endswith('\n\n' + post['url']))
            self.assertTrue(post['text'].isascii())
            self.assertEqual(post['weighted_length'], len(post['text']) - len(post['url']) + 23)
            self.assertLessEqual(post['weighted_length'], 280)
            self.assertTrue(0 < len(post['alt']) <= 1000)
        self.assertEqual(self.items['replay']['url'], 'https://grokagora.com/results/')

    def test_matching_assets_and_copy(self):
        scenes = {
            'holdout': ('When replay falls short', 'harbor wall'),
            'stress': ('Can a simple rule beat a model?', 'mooring ring'),
            'bypass': ('The shorter way around', 'lily pond'),
        }
        for name, post in self.studies.items():
            self.assertEqual(post['url'], f'https://grokagora.com/results/?suite={name}#leaderboard')
            self.assertEqual(post['media'], f'/results/cards/{name}.jpg')
            self.assertEqual(post['preview'], f'/results/cards/{name}-preview.webp')
            self.assertEqual(post['text'], post['finding'] + '\n\n' + post['url'])
            for phrase in scenes[name]:
                self.assertIn(phrase, post['alt'])
            image = posts.ROOT.parent / post['media'][1:]
            preview = posts.ROOT.parent / post['preview'][1:]
            self.assertLess(image.stat().st_size, 5_000_000)
            self.assertLess(preview.stat().st_size, image.stat().st_size)
            self.assertEqual(preview.read_bytes()[8:12], b'WEBP')

    def test_claims_follow_published_measures(self):
        self.assertIn('24 times in 48 attempts', self.studies['holdout']['text'])
        self.assertIn('0.38 cm', self.studies['stress']['text'])
        self.assertIn('109.08 cm', self.studies['bypass']['text'])
        self.assertIn('109.12 cm', self.studies['bypass']['text'])
        stress = self.suites['stress']
        pair = next(c for c in stress['comparisons'] if c['reference'] == 'empirical')
        pair['path_delta_cm'] = 0.154
        self.assertIn('0.15 cm', posts.stress(stress)['text'])
        bypass = self.suites['bypass']
        edge = next(m for m in bypass['methods'] if m['id'] == 'near_end')
        edge['avg_clean_path_cm'] = 170.25
        self.assertIn('170.25 cm', posts.bypass(bypass)['text'])

    def test_changed_evidence_requires_a_new_claim(self):
        for name, method in [('holdout', 'replay'), ('stress', 'empirical'), ('bypass', 'search')]:
            suite = self.suites[name]
            next(m for m in suite['methods'] if m['id'] == method)['clean'] -= 1
            with self.subTest(name=name), self.assertRaises(ValueError):
                getattr(posts, name)(suite)

    def test_replay_holds_out_the_test_placement(self):
        post = self.items['replay']
        self.assertEqual(post['media'], '/results/rehearsal.mp4')
        self.assertIn('seed 107', post['alt'])
        self.assertIn('5 cm higher', post['text'])
        self.assertIn('22.665 cm to 0.856 cm', post['text'])
        self.record['result']['trials'][0]['seed'] = self.record['request']['seed']
        with self.assertRaises(ValueError):
            posts.replay(self.record)

    def test_weighted_limit(self):
        def draft(text):
            return posts.draft('test', text, 'Alt', posts.PAGE, 'rehearsal.mp4', 'rehearsal-poster.webp')

        self.assertEqual(draft('a' * 255)['weighted_length'], 280)
        for text in ['a' * 256, 'https://example.org', '🟢']:
            with self.assertRaises(ValueError):
                draft(text)

    def test_local_export_keeps_originals_and_manual_edits(self):
        with TemporaryDirectory() as path:
            target = Path(path)
            posts.export(self.items, target)
            for name, post in dict(**self.studies, replay=self.items['replay']).items():
                folder = target / name
                original = posts.ROOT.parent / post['media'][1:]
                self.assertEqual((folder / 'post.txt').read_text().strip(), post['text'])
                self.assertEqual((folder / 'alt.txt').read_text().strip(), post['alt'])
                self.assertEqual((folder / original.name).read_bytes(), original.read_bytes())
            self.assertEqual(
                (target / 'replay/rehearsal.vtt').read_bytes(), (posts.ROOT / 'rehearsal.vtt').read_bytes()
            )
            edited = target / 'holdout/post.txt'
            edited.write_text('reviewed')
            with self.assertRaises(FileExistsError):
                posts.export(self.items, target)
            self.assertEqual(edited.read_text(), 'reviewed')


if __name__ == '__main__':
    unittest.main()
