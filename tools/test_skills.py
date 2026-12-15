import ast
import json
import unittest
from hashlib import sha256
from statistics import mean

import skills

DATA = skills.ROOT
REPLAY = DATA / 'replicate'


class SkillTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        raw = (DATA / 'rehearsal.json').read_bytes()
        cls.digest = sha256(raw).hexdigest()
        cls.record = json.loads(raw)
        cls.report = json.loads((REPLAY / 'report.json').read_bytes())
        cls.readme = (REPLAY / 'README.md').read_text(encoding='utf-8')

    def test_registry_lineage_and_evidence(self):
        items = json.loads((DATA / 'skills.json').read_bytes())
        schema = json.loads((DATA / 'skill.schema.json').read_bytes())
        self.assertEqual(json.dumps(items, sort_keys=True), json.dumps(skills.registry(), sort_keys=True))
        self.assertEqual([(i['id'], i['version'], i['parent']) for i in items],
                         [('fetch-lift', 1, None), ('fetch-lift', 2, 1)])
        for item, name in zip(items, ('baseline', 'adapted')):
            self.assertEqual(set(item), set(schema['required']))
            self.assertEqual(item['status'], 'simulation-example')
            self.assertIn(item['status'], schema['properties']['status']['enum'])
            self.assertEqual(item['steps'], schema['properties']['steps']['const'])
            self.assertEqual(item['evidence'], {'file': 'rehearsal.json', 'sha256': self.digest,
                                                    'pointer': '/result/' + name})
            run = self.record['result'][name]
            self.assertEqual(item['scene']['divider_cm'], self.record['request']['wallMm'] / 10)
            self.assertEqual(item['carry_cm'], run['carry_cm'])
            self.assertEqual(item['evaluation'], {
                'seed': run['seed'], 'error_cm': run['final_error_cm'], 'travel_cm': run['path_cm'],
                'placed': bool(run['success']), 'contact': bool(run['contact_sample']),
            })

    def test_report_matches_every_recorded_trial(self):
        report = self.report
        self.assertEqual(report['schema'], 'grokagora-replay-v1')
        self.assertIs(report['verified'], True)
        self.assertEqual(report['record_sha256'], self.digest)
        request = {'seed': report['seed'], 'wallMm': report['wall_mm'], 'diagonal': False}
        self.assertEqual(request, self.record['request'])
        self.assertEqual(request, self.record['result']['request'])
        for key in ('baseline', 'adapted', 'trials', 'winner'):
            self.assertEqual(report[key], self.record['result'][key])
        for method in ('baseline', 'adapted'):
            self.assertEqual(report[method]['seed'], request['seed'])
            self.assertIn(f"{report[method]['final_error_cm']:.3f} cm", self.readme)

    def test_replay_settings_and_practice_selection(self):
        # Read the published constants without importing a physics engine in website CI.
        tree = ast.parse((REPLAY / 'replay.py.txt').read_bytes())
        settings = {node.targets[0].id: ast.literal_eval(node.value) for node in tree.body
                    if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name)
                    and node.targets[0].id in {'SEED', 'WALL_MM', 'PRACTICE', 'HEIGHTS_CM'}}
        self.assertEqual(settings['SEED'], self.report['seed'])
        self.assertEqual(settings['WALL_MM'], self.report['wall_mm'])
        self.assertEqual(settings['PRACTICE'], (40, 41))
        self.assertNotIn(settings['SEED'], settings['PRACTICE'])
        self.assertEqual(len(settings['HEIGHTS_CM']), 4)
        self.assertEqual(len(self.report['trials']), 8)
        qualifying = {}
        for option, height in enumerate(settings['HEIGHTS_CM']):
            runs = [r for r in self.report['trials'] if r['option'] == option]
            self.assertCountEqual([r['seed'] for r in runs], settings['PRACTICE'])
            self.assertEqual({r['carry_cm'] for r in runs}, {height})
            if all(r['success'] and not r['contact_sample'] for r in runs):
                qualifying[option] = mean(r['path_cm'] for r in runs)
        winner = min(qualifying, key=qualifying.get)
        self.assertEqual(winner, self.report['winner'])
        self.assertEqual(settings['HEIGHTS_CM'][winner], self.report['adapted']['carry_cm'])

    def test_readme_sample_comparisons(self):
        rows = self.report['comparisons']
        seeds = [row['seed'] for row in rows]
        self.assertEqual(seeds, list(range(108, 116)))
        candidate = self.report['wall_mm'] / 10 + 3.25
        self.assertIn('--seeds ' + ' '.join(map(str, seeds)) + f' --carry-cm {candidate}', self.readme)
        for row in rows:
            for name in ('baseline', 'adapted', 'candidate'):
                run = row[name]
                height = candidate if name == 'candidate' else self.report[name]['carry_cm']
                self.assertEqual(run['seed'], row['seed'])
                self.assertEqual(run['carry_cm'], height)
                self.assertEqual(run['success'], int(run['final_error_cm'] < 5))
                self.assertGreater(run['path_cm'], 0)
                if name in ('adapted', 'candidate'):
                    self.assertEqual((run['success'], run['contact_sample']), (1, 0))
        self.assertIn('placed cleanly on all eight extra seeds', self.readme)
        selected, alternative = (mean(row[key]['path_cm'] for row in rows) for key in ('adapted', 'candidate'))
        self.assertIn(f'{selected:.2f} cm and {alternative:.2f} cm respectively', self.readme)
