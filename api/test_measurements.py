import json
import unittest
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

    def test_private_paths_and_writes(self):
        for path in ('/api/scout', '/api/simulate', '/api/console', '/lab/'):
            for method in ('GET', 'POST'):
                with self.subTest(path=path, method=method):
                    self.assertEqual(self.request(path, method)[0], 404)
        self.assertEqual(self.request('/api/research', 'POST')[0], 405)
