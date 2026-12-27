import json
import unittest
from statistics import mean
from wsgiref.util import setup_testing_defaults

from measurements import application


class PublicData(unittest.TestCase):
    def request(self, path, method='GET'):
        env, response = {}, {}
        setup_testing_defaults(env)
        env.update(PATH_INFO=path, REQUEST_METHOD=method)

        def start(status, headers):
            response.update(status=status, headers=dict(headers))

        body = b''.join(application(env, start))
        return int(response['status'][:3]), json.loads(body) if body else None

    def test_published_results(self):
        health = self.request('/api/health')[1]
        self.assertEqual(health['mode'], 'public')
        self.assertIs(health['scout'], False)
        self.assertEqual(self.request('/api/benchmarks')[1]['holdout']['learned']['count'], 48)
        self.assertEqual(len(self.request('/api/research')[1]), 4)
        self.assertEqual(self.request('/api/research', 'HEAD'), (200, None))

    def test_scout_replay(self):
        expected = {
            'twin': ([1, 4], []),
            'skills': ([4], []),
            'factorized': ([], [2, 3]),
            'feedback': ([], [2, 3, 4]),
        }
        for item in self.request('/api/research')[1]:
            report = item['report']
            self.assertEqual(report['contact_hz'], 500)
            self.assertEqual(len(report['trials']), 4)
            for side, contacts in zip(('baseline', 'candidate'), expected.pop(item['track'])):
                paths = []
                for i, pair in enumerate(report['trials'], 1):
                    trial = pair[side]
                    self.assertLess(trial['final_error_cm'], 5)
                    self.assertEqual(trial['contact_sample'], int(i in contacts))
                    self.assertIs(trial['clean'], i not in contacts)
                    if trial['clean']:
                        paths.append(trial['path_cm'])
                self.assertEqual(report[side]['clean'], len(paths))
                self.assertEqual(report[side]['mean_clean_path_cm'], round(mean(paths), 2))
        self.assertFalse(expected)

    def test_private_paths_and_writes(self):
        for path in ('/api/scout', '/api/simulate', '/api/console', '/lab/'):
            for method in ('GET', 'POST'):
                with self.subTest(path=path, method=method):
                    self.assertEqual(self.request(path, method)[0], 404)
        self.assertEqual(self.request('/api/research', 'POST')[0], 405)
