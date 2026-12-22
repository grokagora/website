"""Reconcile the accessible height table with both contact checks."""

import csv
import re
import unittest
from pathlib import Path
from xml.etree import ElementTree

RESULTS = Path(__file__).resolve().parents[1] / 'public/results'


def by_height(name):
    with (RESULTS / name).open(newline='') as source:
        rows = list(csv.DictReader(source))
    heights = {r['height_cm']: r for r in rows}
    if len(heights) != len(rows):
        raise ValueError(f'Duplicate divider height in {name}')
    return heights


def contacts(row):
    return sum(int(row[key]) for key in ('fixed_contacts', 'local_contacts', 'tree_contacts'))


class ContactHeights(unittest.TestCase):
    def test_runs_by_height(self):
        coarse = by_height('clearance.csv')
        audit = by_height('contact-audit.csv')
        self.assertEqual(coarse.keys(), audit.keys())
        page = (RESULTS / 'index.html').read_text()
        match = re.search(r'<table id="height-contacts".*?</table>', page, re.S)
        self.assertIsNotNone(match, 'Missing comparison by divider height')
        table = ElementTree.fromstring(match[0])
        rows = table.findall('tbody/tr')
        self.assertEqual([row[0].text for row in rows], [f'{h} cm' for h in sorted(audit, key=float)])

        new = []
        for row in rows:
            height = row[0].text.removesuffix(' cm')
            before, after = coarse[height], audit[height]
            counts = contacts(before), contacts(after), int(after['missed_at_25_hz'])
            self.assertEqual(counts[1] - counts[0], counts[2])
            self.assertEqual([int(cell.text) for cell in row[1:]], list(counts))
            self.assertEqual(row[3].get('style'), f'--extra:{counts[2]}')
            for sample in before, after:
                self.assertEqual(3 * int(sample['cases']), 18)
                self.assertEqual(int(sample['within_target_runs']), 18)
            changed = counts[0] == 0 and counts[1] > 0
            self.assertEqual(row.get('class') == 'new-contact', changed)
            if changed:
                new.append(height)

        self.assertEqual(new, ['9.8', '12.8', '15.6'])
        for key, heights in [('all', audit), ('new', new)]:
            total = table.find(f'tfoot/tr[@class="{key}"]')
            low = sum(contacts(coarse[h]) for h in heights)
            high = sum(contacts(audit[h]) for h in heights)
            self.assertEqual(total[0].text, f'{18 * len(heights)} runs')
            self.assertEqual([int(cell.text) for cell in total[1:]], [low, high, high - low])
