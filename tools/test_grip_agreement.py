"""Check the two friction models against the original load sweep."""

import csv
import re
import unittest
from pathlib import Path
from xml.etree import ElementTree

PUBLIC = Path(__file__).resolve().parents[1] / 'public'


class GripAgreement(unittest.TestCase):
    def test_comparison(self):
        page = (PUBLIC / 'results/index.html').read_text()
        section = re.search(r'<section [^>]*id="grip-agreement"[^>]*>.*?</section>', page, re.S)
        self.assertIsNotNone(section)
        panel = ElementTree.fromstring(section[0])
        table = panel.find('.//table')
        self.assertEqual([th.text for th in table.findall('thead/tr/th')], ['Passed under', '0.24 s', '0.40 s'])
        with (PUBLIC / 'results/grip.csv').open(newline='') as source:
            original = list(csv.DictReader(source))
        passed = sum(int(r['both_clean']) == 96 and min(float(r['exact_saved_total_cm']),
                     float(r['low_saved_total_cm'])) >= 48 * 0.5 for r in original)

        rows = table.findall('tbody/tr')
        values = {row[0].text: [int(td.text) for td in row.findall('td')] for row in rows}
        self.assertEqual(values, {'Both models': [passed, 14], 'Elliptic only': [22, 30],
                                  'Pyramidal only': [0, 0], 'Neither': [20, 10]})
        self.assertEqual([sum(col) for col in zip(*values.values())], [len(original), len(original)])
        for td in table.findall('tbody/tr/td'):
            self.assertEqual(td.get('style'), f'--count:{td.text}')
        elliptic = values['Both models'][1] + values['Elliptic only'][1]
        self.assertIn(f'{elliptic} of {len(original)} settings', ''.join(panel.itertext()))
        self.assertIn('https://github.com/grokagora/.github/tree/main/research/robotics/grip-agreement', section[0])

    def test_study_links(self):
        for folder in ('research', 'research/friction', 'docs'):
            with self.subTest(page=folder):
                page = (PUBLIC / folder / 'index.html').read_text()
                self.assertIn('href="/results/#grip-agreement"', page)
