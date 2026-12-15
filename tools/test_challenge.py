import json
import unittest
from decimal import Decimal
from itertools import combinations, product
from pathlib import Path
from statistics import mean

REPLAY = Path(__file__).resolve().parents[1] / 'public/results/replicate'
METHODS = ('frozen', 'adaptive', 'control')


def clean(run):
    return run['success'] == 1 and run['contact_sample'] == 0


class HeightChallengeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = json.loads((REPLAY / 'challenge.json').read_bytes())
        cls.cases = cls.report['trials']
        cls.page = (REPLAY / 'index.html').read_text(encoding='utf-8')
        cls.design = (REPLAY / 'challenge.md').read_text(encoding='utf-8')

    def test_paired_grid_and_commands(self):
        self.assertEqual(self.report['schema'], 'grokagora-height-challenge-v1')
        walls, seeds = self.report['walls_mm'], self.report['seeds']
        self.assertEqual(walls, [165, 185, 195, 205, 225, 235])
        self.assertEqual(seeds, list(range(8601, 8613)))
        self.assertCountEqual([(c['wall_mm'], c['seed']) for c in self.cases], product(walls, seeds))
        for case in self.cases:
            height = case['wall_mm']
            self.assertEqual(set(case), {'wall_mm', 'seed', *METHODS})
            if height == 195:
                self.assertEqual(case['adaptive'], case['frozen'])
            for method, command in zip(METHODS, (22.75, height / 10 + 3.25, 27)):
                run = case[method]
                with self.subTest(wall=height, seed=case['seed'], method=method):
                    self.assertEqual(run['seed'], case['seed'])
                    self.assertEqual(run['carry_cm'], command)
                    self.assertGreater(run['path_cm'], 0)
                    self.assertGreater(run['lift_peak_cm'], 0)
                    self.assertGreaterEqual(run['final_error_cm'], 0)
                    self.assertEqual(run['success'], int(run['final_error_cm'] < 5))
                    self.assertEqual(run['success'], int(method != 'frozen' or height <= 205))
                    self.assertEqual(run['contact_sample'], int(method == 'frozen' and height >= 205))

    def test_all_outcomes_and_height_summaries(self):
        groups = self.report['by_height']
        self.assertEqual(set(groups), {str(height) for height in self.report['walls_mm']})
        for height, summary in [(None, self.report['totals']), *groups.items()]:
            cases = [c for c in self.cases if height is None or str(c['wall_mm']) == height]
            self.assertEqual(set(summary), set(METHODS))
            for method in METHODS:
                runs = [c[method] for c in cases]
                misses = sum(r['final_error_cm'] >= 5 for r in runs)
                contacts = sum(r['contact_sample'] for r in runs)
                self.assertEqual(summary[method], {
                    'cases': len(runs), 'clean': sum(map(clean, runs)), 'misses': misses, 'contacts': contacts,
                    'miss_rate': misses / len(runs), 'contact_rate': contacts / len(runs),
                })

    def test_shared_clean_paths(self):
        groups = self.report['paired_paths']
        self.assertCountEqual([tuple(g['methods']) for g in groups], [*combinations(METHODS, 2), METHODS])
        for group in groups:
            methods = group['methods']
            shared = [c for c in self.cases if all(clean(c[m]) for m in methods)]
            self.assertEqual(group['clean_pairs'], len(shared))
            averages = {m: round(mean(c[m]['path_cm'] for c in shared), 2) for m in methods}
            self.assertEqual(group['mean_path_cm'], averages)
        saving = mean(c['control']['path_cm'] - c['adaptive']['path_cm'] for c in self.cases)
        self.assertIn(f'saving {saving:.2f} cm per placement', self.design)

    def test_eight_start_saving_uses_paired_differences(self):
        sample = json.loads((REPLAY / 'report.json').read_bytes(), parse_float=Decimal)
        pairs = sample['comparisons']
        self.assertEqual(len(pairs), 8)
        self.assertTrue(all(clean(c['adapted']) and clean(c['candidate']) for c in pairs))
        saving = mean(c['adapted']['path_cm'] - c['candidate']['path_cm'] for c in pairs)
        self.assertEqual(saving, Decimal('2.45375'))
        self.assertIn(f'{saving:.2f} cm', self.page)
