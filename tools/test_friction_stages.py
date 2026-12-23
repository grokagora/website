"""Keep the friction comparison tied to the published fixed-duration runs."""

import csv
import hashlib
import json
import re
import unittest
from pathlib import Path
from xml.etree import ElementTree

STUDY = Path(__file__).resolve().parents[1] / 'public/research/friction'
PAGE = (STUDY / 'index.html').read_text()


def counts(name):
    marker = f'<script id="{name}" type="application/json">'
    return json.loads(PAGE.split(marker, 1)[1].split('</script>', 1)[0])


class FrictionStages(unittest.TestCase):
    def test_fixed_duration_counts(self):
        pads = counts('pad-counts')
        clean = counts('data')
        expected = {}
        with (STUDY / 'summary.csv').open(newline='') as source:
            for row in csv.DictReader(source):
                if (row['source'], row['step_ms'], row['impratio']) != ('live', '2', '1'):
                    continue
                if row['policy'] not in ('short', 'middle', 'long'):
                    continue
                self.assertEqual(row['n'], '96')
                ms = int(float(row['grasp_ms']))
                key = f"{row['grip_mu']}/{row['force_n']}/{ms}/{row['cone']}"
                reading = row['under_mm']
                self.assertEqual(clean[key][reading], int(row['clean']))
                pair = expected.setdefault(key, {})
                self.assertNotIn(reading, pair)
                pair[reading] = [int(row['grasp_two_pads']), int(row['cross_two_pads'])]
        self.assertEqual(len(expected), 24)
        self.assertEqual(expected.keys(), clean.keys())
        self.assertTrue(all(set(pair) == {'0', '5'} for pair in expected.values()))
        self.assertEqual(pads, expected)

    def test_static_comparison(self):
        section = re.search(r'<section [^>]*id="evidence">.*?</section>', PAGE, re.S)
        panel = ElementTree.fromstring(section[0])
        times = panel.findall('.//select[@id="grasp"]/option')
        self.assertEqual([opt.get('value') for opt in times], ['240', '320', '400'])
        self.assertEqual([opt.get('value') for opt in times if 'selected' in opt.attrib], ['320'])
        rows = panel.findall('.//tbody/tr')
        self.assertEqual([[int(td.text) for td in tr.findall('td')] for tr in rows],
                         [[192, 192], [0, 192], [0, 192]])
        self.assertIn('192', panel.find('.//caption').text)

    def test_asset_versions(self):
        for asset in ('study.js', 'study.css'):
            digest = hashlib.sha256((STUDY / asset).read_bytes()).hexdigest()[:8]
            self.assertIn(f'/research/friction/{asset}?v={digest}', PAGE)
