"""Reconstruct paired outcomes from the published command replay archive."""

import csv
import io
import json
import unittest
from itertools import product
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile

STUDY = Path(__file__).resolve().parents[1] / 'public/research/friction'


def conditions(source):
    for row in csv.DictReader(source):
        if (row['grip_mu'], row['force_n'], row['step_ms'], row['impratio']) != ('0.5', '150', '2', '1'):
            continue
        if row['policy'] in ('short', 'long'):
            yield (row['cone'], row['policy'], row['under_mm'], row['source']), row


class FrictionPairs(unittest.TestCase):
    def test_matched_counts(self):
        starts = {}
        trials = {}
        with ZipFile(STUDY / 'friction-study.zip') as archive:
            with archive.open('friction-study/discovery/cone/evidence/trials.csv') as raw:
                for key, row in conditions(io.TextIOWrapper(raw)):
                    seed = row['seed']
                    group = trials.setdefault(key, {})
                    self.assertNotIn(seed, group)
                    self.assertEqual(starts.setdefault(seed, row['start_sha256']), row['start_sha256'])
                    self.assertEqual(float(row['final_error_cm']) < 5, row['success'] == '1')
                    group[seed] = row
        self.assertEqual(len(starts), 96)
        self.assertEqual(len(set(starts.values())), 96)

        outcomes = {}
        with (STUDY / 'summary.csv').open(newline='') as source:
            for key, row in conditions(source):
                group = trials[key]
                self.assertEqual(group.keys(), starts.keys())
                self.assertNotIn(key, outcomes)
                hit = {s for s, r in group.items() if r['success'] == '1'}
                touched = {s for s, r in group.items() if r['contact_steps']}
                pads = {s for s, r in group.items() if r['cross_pads'] == '2'}
                outcomes[key] = dict(hit=hit, touched=touched, clean=hit - touched, pads=pads)
                self.assertEqual([len(group), len(hit), len(touched), len(hit - touched), len(pads)],
                                 [int(row['n']), 96 - int(row['misses']), int(row['contacts']),
                                  int(row['clean']), int(row['cross_two_pads'])], key)
        self.assertEqual(len(outcomes), 16)
        self.assertEqual(outcomes.keys(), trials.keys())

        expected = {}
        for cone, policy, reading in product(('pyramidal', 'elliptic'), ('short', 'long'), ('0', '5')):
            other = 'elliptic' if cone == 'pyramidal' else 'pyramidal'
            live = (cone, policy, reading, 'live')
            replay = (cone, policy, reading, other)
            donor = trials[other, policy, reading, 'live']
            for seed, row in trials[replay].items():
                self.assertEqual(row['inputs_sha256'], donor[seed]['inputs_sha256'])
            counts = {}
            for measure, a in outcomes[live].items():
                b = outcomes[replay][measure]
                counts[measure] = [len(a & b), len(a - b), len(b - a), len(starts.keys() - a - b)]
            expected['/'.join((cone, policy, reading))] = counts

        page = (STUDY / 'index.html').read_text()
        marker = '<script id="matched-counts" type="application/json">'
        self.assertEqual(page.count(marker), 1)
        self.assertEqual(json.loads(page.split(marker)[1].split('</script>', 1)[0]), expected)

    def test_default_comparison_without_scripts(self):
        page = (STUDY / 'index.html').read_text()
        figure = page.split('id="matched">', 1)[1].split('<figure>', 1)[1].split('</figure>', 1)[0]
        table = ElementTree.fromstring('<figure>' + figure + '</figure>').find('table')
        self.assertEqual(table.findtext('caption'), '192 pairs · Pyramidal · 0.40 s · Both readings')
        self.assertEqual([th.text for th in table.findall('thead/tr/th')[1:]],
                         ['Both', 'Live only', 'Replay only', 'Neither'])
        rows = {r.attrib['data-outcome']: [int(c.text) for c in r.findall('td')]
                for r in table.findall('tbody/tr')}
        self.assertEqual(rows, {'hit': [0, 2, 2, 188], 'touched': [192, 0, 0, 0],
                                'clean': [0, 0, 0, 192], 'pads': [0, 0, 0, 192]})
