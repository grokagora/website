import json
import shutil
import subprocess
import sys
import unittest
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory

import benchmark

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
DATA = PUBLIC / 'results'


class BenchmarkTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.board = benchmark.leaderboard(DATA)
        cls.suites = cls.board['suites']

    def test_release_matches_api_and_source(self):
        self.assertEqual(self.board, json.loads((DATA / 'leaderboard.json').read_bytes()))
        self.assertEqual((DATA / 'verify.py.txt').read_bytes(), Path(benchmark.__file__).read_bytes())
        api = json.loads((PUBLIC / 'api/benchmarks.json').read_bytes())
        for name, suite in self.suites.items():
            summary = {m['id']: {field: m[field] for field in api[name][m['id']]} for m in suite['methods']}
            self.assertEqual(summary, api[name])
            for method in suite['methods']:
                self.assertEqual(method['clean'] + method['failures'], method['count'])
                self.assertEqual(method['placed'] + method['misses'], method['count'])
                self.assertEqual(sum(split['count'] for split in suite['splits']), method['count'])

    def test_pairing_and_proper_ablation_denominators(self):
        holdout = self.suites['holdout']
        self.assertEqual((holdout['rows'], holdout['count'], holdout['seeds']), (288, 48, 48))
        baseline, replay = holdout['comparisons'][:2]
        self.assertEqual((baseline['reference'], baseline['gains'], baseline['losses']), ('uncorrected', 11, 0))
        self.assertEqual(baseline['clean_p'], 2 / 2**11)
        self.assertEqual(baseline['clean_p_holm'], 0.015625)
        self.assertEqual(baseline['both_clean'], 37)
        self.assertAlmostEqual(baseline['path_delta_cm'], 0.688919)
        self.assertEqual((replay['reference'], replay['both_clean'], replay['delta_pp']), ('replay', 24, 50))
        self.assertAlmostEqual(replay['path_delta_cm'], -10.325417)
        stress = self.suites['stress']['comparisons'][0]
        self.assertIsNone(stress['clean_p'])
        self.assertIsNone(stress['clean_p_holm'])
        self.assertEqual(stress['path_signs'], {'positive': 80, 'negative': 16, 'tied': 0})
        self.assertAlmostEqual(stress['path_delta_cm'], 0.37875)
        self.assertEqual(self.board['holm_tests'], 24)

    def test_shared_seeds_get_one_vote_across_all_geometries(self):
        detours = self.suites['bypass']
        self.assertEqual((len(detours['splits']), detours['count'], detours['seeds']), (6, 48, 8))
        nearest = detours['comparisons'][0]
        self.assertEqual(nearest['both_clean'], 48)
        self.assertEqual(nearest['path_signs'], {'positive': 8, 'negative': 0, 'tied': 0})
        self.assertEqual(nearest['path_p'], 2 / 2**8)
        self.assertEqual(nearest['path_p_holm'], 0.1171875)
        high = detours['methods'][-1]
        self.assertEqual((high['failures'], high['misses'], high['contacts']), (48, 47, 48))
        self.assertIsNone(high['avg_clean_path_cm'])
        self.assertIsNone(detours['comparisons'][-1]['path_p'])
        self.assertIsNone(detours['comparisons'][-1]['path_delta_cm'])

    def test_layout_changes_the_paired_travel_comparison(self):
        stress = self.suites['stress']
        straight, diagonal = stress['splits']
        for view, expected in [(stress, (52, 0, 44, -0.121667)), (straight, (36, 0, 12, -0.330208)),
                               (diagonal, (16, 0, 32, 0.086875))]:
            pair = view['comparisons'][1]
            self.assertEqual(pair['reference'], 'extra_quarter')
            self.assertEqual(pair['both_clean'], view['count'])
            self.assertEqual((pair['shorter'], pair['tied'], pair['longer'], pair['path_delta_cm']), expected)
        fitted = diagonal['comparisons'][0]
        self.assertEqual((fitted['shorter'], fitted['longer'], fitted['path_delta_cm']), (0, 48, 0.5875))

    def test_layout_counts_reconcile_without_new_hypothesis_tests(self):
        for suite in self.suites.values():
            for i, total in enumerate(suite['comparisons']):
                groups = [part['comparisons'][i] for part in suite['splits']]
                for group in groups:
                    self.assertEqual(group['reference'], total['reference'])
                    self.assertTrue({'clean_p', 'path_p', 'clean_p_holm', 'path_p_holm'}.isdisjoint(group))
                    self.assertEqual(group['shorter'] + group['tied'] + group['longer'], group['both_clean'])
                    self.assertEqual(group['path_delta_cm'] is None, group['both_clean'] == 0)
                for key in ('both_clean', 'gains', 'losses', 'neither_clean', 'shorter', 'tied', 'longer'):
                    self.assertEqual(sum(group[key] for group in groups), total[key])
        replay = self.suites['bypass']['comparisons'][1]
        self.assertEqual((replay['shorter'], replay['longer'], replay['seeds']), (31, 8, 8))

    def test_conditional_bounds_use_independent_seed_count(self):
        for suite in self.suites.values():
            low, high = suite['methods'][0]['clean_ci95']
            self.assertEqual(high, 1)
            exact = 0.025 ** (1 / suite['seeds'])
            self.assertLessEqual(low, exact)
            self.assertLess(exact - low, 1e-6)
        self.assertEqual(benchmark.clean_interval(0, 48, 8), [0, 0.369417])
        self.assertEqual(benchmark.sign_test([1, -2, 0])[1], 1)
        self.assertIsNone(benchmark.sign_test([0, 0])[1])

    def test_competition_ties_precede_rounding(self):
        case = benchmark.Case(1, Decimal(13), 'straight')
        tie = benchmark.Trial(True, False, Decimal('111.001'))
        rows = {'learned': tie, 'replay': tie, 'geometry': benchmark.Trial(True, False, Decimal('111.002')),
                    'fixed_high': benchmark.Trial(False, True, Decimal(9)),
                    'uncorrected': benchmark.Trial(True, True, Decimal(8))}
        paired = benchmark.compare({case: rows}, 'learned', 'replay')
        self.assertEqual((paired['shorter'], paired['tied'], paired['longer'], paired['path_delta_cm']), (0, 1, 0, 0))
        methods = benchmark.ranking({case: rows})['methods']
        self.assertEqual([m['rank'] for m in methods], [1, 1, 3, 4, 4])
        self.assertEqual(methods[0]['avg_clean_path_cm'], methods[2]['avg_clean_path_cm'])

    def test_invalid_or_unpaired_evidence_is_rejected(self):
        rows = (DATA / 'holdout.csv').read_bytes().splitlines()
        for changed in (rows[:-1], rows + [rows[1]], [rows[0], rows[1].replace(b'105.9', b'NaN'), *rows[2:]],
                        [rows[0], rows[1].replace(b'0.604', b'5.1'), *rows[2:]]):
            with self.assertRaises(ValueError):
                benchmark.parse(b'\n'.join(changed), 'holdout')
        raw = (DATA / 'bypass_trials.csv').read_bytes()
        with self.assertRaisesRegex(ValueError, 'clean flag'):
            benchmark.parse(raw.replace(b',high,0,', b',high,1,', 1), 'bypass')

    def test_standalone_download_recomputes_and_detects_changes(self):
        with TemporaryDirectory() as tmp:
            directory = Path(tmp)
            for name in ('verify.py.txt', 'leaderboard.json', *(s['file'] for s in self.suites.values())):
                shutil.copyfile(DATA / name, directory / name)
            command = [sys.executable, '-I', '-B', 'verify.py.txt']
            subprocess.run(command, cwd=directory, check=True, capture_output=True)
            result = subprocess.check_output([*command, '--json'], cwd=directory)
            self.assertEqual(json.loads(result), self.board)
            with (directory / 'holdout.csv').open('ab') as stream:
                stream.write(b'\n')
            run = subprocess.run(command, cwd=directory, check=False, text=True, capture_output=True)
            self.assertNotEqual(run.returncode, 0)
            self.assertIn('SHA-256 mismatch for holdout.csv', run.stderr)
            shutil.copyfile(DATA / 'holdout.csv', directory / 'holdout.csv')
            file = directory / 'leaderboard.json'
            file.write_bytes(file.read_bytes().replace(b'"rank": 1', b'"rank": 2', 1))
            run = subprocess.run(command, cwd=directory, check=False, text=True, capture_output=True)
            self.assertNotEqual(run.returncode, 0)
            self.assertIn('differs from leaderboard.json', run.stderr)
