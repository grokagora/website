"""Build the dated research brief with ReportLab, Pillow and fonttools[woff]."""

import os
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import letter
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont as PDFFont
from reportlab.pdfgen.canvas import Canvas

PUBLIC = Path(__file__).resolve().parents[1] / 'public'
SITE = 'https://grokagora.com'
DATE = datetime(2026, 12, 20, tzinfo=timezone.utc)
PAPER, INK, SEA, BRASS, RULE, MIST = map(HexColor, (
    '#fffaf1', '#103f3d', '#31594e', '#855619', '#acbeb4', '#e1ebe4',
))
WIDTH, HEIGHT = letter
LEFT, RIGHT = 46, WIDTH - 46


def fonts():
    for name in ('dm-sans', 'mono', 'newsreader'):
        font = TTFont(PUBLIC / 'vendor' / f'{name}.woff2', recalcTimestamp=False)
        font.flavor = None
        data = BytesIO()
        font.save(data)
        data.seek(0)
        pdfmetrics.registerFont(PDFFont(name, data))
    pdfmetrics.registerFont(PDFFont('brand', str(PUBLIC / 'brand/files/GrokagoraDisplay-Italic.ttf')))


def text(pdf, x, y, value, font='dm-sans', size=12, color=INK, right=False):
    pdf.setFillColor(color)
    pdf.setFont(font, size)
    draw = pdf.drawRightString if right else pdf.drawString
    draw(x, HEIGHT - y, value)


def paragraph(pdf, y, value, size=12, lines=3):
    body = simpleSplit(value, 'dm-sans', size, RIGHT - LEFT)
    if len(body) > lines:
        raise ValueError(f'Text exceeds {lines} lines at {y}: {value}')
    for i, line in enumerate(body):
        text(pdf, LEFT, y + i * (size + 5), line, size=size, color=SEA)


def rule(pdf, y):
    pdf.setStrokeColor(RULE)
    pdf.setLineWidth(.6)
    pdf.line(LEFT, HEIGHT - y, RIGHT, HEIGHT - y)


def link(pdf, y, label, path, right=False):
    width = pdfmetrics.stringWidth(label, 'dm-sans', 10.5)
    x = RIGHT - width if right else LEFT
    text(pdf, x, y, label, size=10.5)
    pdf.setStrokeColor(BRASS)
    pdf.setLineWidth(.65)
    pdf.line(x, HEIGHT - y - 3, x + width, HEIGHT - y - 3)
    pdf.linkURL(SITE + path, (x, HEIGHT - y - 6, x + width, HEIGHT - y + 11))


def page(pdf, number, field, title):
    pdf.setFillColor(PAPER)
    pdf.rect(0, 0, WIDTH, HEIGHT, fill=1, stroke=0)
    with Image.open(PUBLIC / 'brand/files/Grokagora-coin.png') as coin:
        coin.thumbnail((150, 150), Image.Resampling.LANCZOS)
        pdf.drawImage(ImageReader(coin), LEFT, HEIGHT - 57, 30, 30, mask='auto')
    text(pdf, LEFT + 35, 49, 'Grokagora', 'brand', 23)
    text(pdf, RIGHT, 46, f'RESEARCH RESULTS    /    {DATE:%d %b %Y}'.upper(), 'mono', 9.5, SEA, right=True)
    rule(pdf, 73)
    text(pdf, LEFT, 104, field, 'mono', 10, BRASS)
    text(pdf, LEFT, 146, title, 'newsreader', 34)
    rule(pdf, 733)
    link(pdf, 758, 'grokagora.com/research', '/research/')
    text(pdf, RIGHT, 758, f'0{number}   /   03', 'mono', 9.5, SEA, right=True)


def robotics(pdf):
    page(pdf, 1, 'ROBOTICS    /    MUJOCO', 'A fixed margin kept every lift clear.')
    paragraph(pdf, 174, 'We tested three lift rules on 72 new placements. All 216 simulated runs ended within 5 cm '
              'of the target. Only the fixed 3.25 cm margin cleared the divider every time.')

    pdf.setFillColor(MIST)
    pdf.rect(LEFT, HEIGHT - 286, RIGHT - LEFT, 32, fill=1, stroke=0)
    rows = [
        ('CLEARANCE RULE', 'CLEAN RUNS', 'CONTACTS', 'MEAN TRAVEL'),
        ('Fixed 3.25 cm', '72 / 72', '0', '114.963 cm'),
        ('Two nearest training heights', '45 / 72', '27', '114.922 cm'),
        ('Learned decision tree', '39 / 72', '33', '114.922 cm'),
    ]
    for i, row in enumerate(rows):
        y = 242 + i * 32
        for j, (value, x) in enumerate(zip(row, (LEFT + 9, 342, 432, RIGHT - 9))):
            font = 'dm-sans' if i and not j else 'mono'
            text(pdf, x, y, value, font, 11.5 if i else 9.5, INK if i else SEA, right=j > 0)
        rule(pdf, y + 12)
    paragraph(pdf, 369, 'Correction. Our original 25 Hz check found 18 runs with contact. Checking every physics '
              'step at 500 Hz found 60. Mean travel covers the 36 placements that all three rules cleared at '
              '500 Hz. The separate benchmarks below retain their original sampling.', size=11)
    link(pdf, 421, 'Review the clearance test', '/results/#clearance')
    link(pdf, 421, 'Compare two lift paths', '/results/#waypoint', right=True)

    rule(pdf, 445)
    text(pdf, LEFT, 477, 'Three earlier benchmarks', 'newsreader', 24)
    text(pdf, RIGHT, 475, '912 SEPARATE TRIALS', 'mono', 9.5, BRASS, right=True)
    paragraph(pdf, 505, 'Lift transfer. Direct replay achieved 24 clean runs in 48 attempts. An earlier learned '
              'lift and a fixed 4.5 cm margin both achieved 48, averaging 119.57 and 121.70 cm of travel.', lines=2)
    paragraph(pdf, 552, 'New heights. The earlier learned lift and a fixed 3.25 cm margin both cleared all '
              '96 placements. The fixed rule averaged 118.91 cm of travel against 119.29 cm for the model.', lines=2)
    paragraph(pdf, 599, 'Detours. Going around the nearer edge averaged 109.08 cm, searching for a route '
              '109.12 cm and going over the divider 149.37 cm. Each method made 48 clean placements out of 48.', lines=2)
    paragraph(pdf, 649, 'A clean run requires an error below 5 cm and no sampled divider contact. Sampling can '
              'miss brief contacts. These simulations do not establish energy savings or performance on a real robot.',
              size=10.5, lines=2)
    link(pdf, 702, 'Compare the three benchmarks', '/results/#leaderboard')
    link(pdf, 702, 'Reproduce the seed 107 demonstration', '/results/replicate/', right=True)
    pdf.showPage()


def acoustics(pdf):
    page(pdf, 2, 'BIOACOUSTICS    /    FIRST SIGNAL', 'Which recording fits the calls?')
    paragraph(pdf, 174, 'We removed the recording names and shifted the times in 81 patterns of marked fin whale '
              'calls. Among 1,113 Antarctic recordings and 708 possible shifts, the search found the right '
              'recording and five-second alignment in 33 cases.')

    text(pdf, LEFT, 239, 'MARKED CLIPS PER PATTERN', 'mono', 9.5, SEA)
    text(pdf, RIGHT, 239, 'EXACT MATCHES', 'mono', 9.5, SEA, right=True)
    for i, (label, hits, total) in enumerate([('1 to 4', 0, 23), ('5 to 19', 2, 14), ('20 or more', 31, 44)]):
        y = 263 + i * 24
        text(pdf, LEFT, y, label)
        for width, color in [(1, MIST), (hits / total, INK)]:
            pdf.setFillColor(color)
            pdf.rect(158, HEIGHT - y - 1, 295 * width, 11, fill=1, stroke=0)
        text(pdf, RIGHT, y, f'{hits} / {total}', 'mono', 11.5, right=True)
    paragraph(pdf, 338, 'The 44 densest patterns came from two locations. In 100 runs with the gaps shuffled, '
              'the search found an average of 0.42 correct recordings per run, even allowing any shift.', size=11)
    link(pdf, 377, 'Try the 81 searches', '/research/clock/')

    studies = [
        ('When the source is missing', 'Inspect the wider search', 'clock/#transfer',
         'In a wider test across 2,241 hours, the two halves had to pick the same match. Of 261 queries, '
         '83 matched exactly, none matched incorrectly and 178 got no answer. With the true source '
         'removed, the search returned one false match and declined the other 260.'),
        ('A station audit in the Pacific', 'Check the timestamps', 'one-bit/#pacific',
         'Two tables shared 2,358 identical time and frequency pairs. Comparing up to five stations '
         'identified the documented station on all 19 selected dates using hour-long windows. Only two '
         'stations supplied marks, and shorter windows produced errors.'),
        ('A month in 4.41 MB', 'Score the Azores recordings', 'one-bit/',
         'At 10% review per hour in the Azores, a one-bit index reached 3,260 marked pulses against '
         '3,317 for the strongest full-signal method. In Antarctica, none of the six sites with eligible '
         'marks met both performance goals. These counts cannot tell us how many calls went unmarked.'),
    ]
    sections(pdf, 414, 110, studies)


def sections(pdf, start, step, studies):
    for i, (field, label, path, finding) in enumerate(studies):
        y = start + step * i
        rule(pdf, y - 22)
        text(pdf, LEFT, y + 6, field, 'newsreader', 22)
        link(pdf, y + 4, label, '/research/' + path, right=True)
        paragraph(pdf, y + 31, finding, size=11.5, lines=3)
    pdf.showPage()


def other_fields(pdf):
    page(pdf, 3, 'FIVE MORE FIELDS', 'Predictions, proofs and trade-offs')
    studies = [
        ('Astronomy', 'Check the observations', '#kepler136',
         'In 27 paired Gaia visits, a four-hour wave tracked the faint pair beside Kepler-136 more closely '
         'than the planet host. All eight TESS sectors favored the Palomar prediction from the same years. '
         'A shift in phase could explain the timing without an orbital change.'),
        ('Lunar seismology', 'Check the forecast', 'apollo/#soil',
         'At Apollo 15, adding a simulated soil temperature gradient to a calendar model raised prediction '
         'error by 35.5% on 34 later nights. We measured the ratio of power in two frequency bands. '
         'The source of the vibrations remains open.'),
        ('Mathematics', 'Explore both tilings', 'squares/',
         'How many sets of squares fill a rectangle? With one square each of sides 6, 7 and 8 per set, '
         'the minimum is 56 sets. With sides 9 through 14, it is 48. Both constructions appeared in a '
         '2005 table. We proved that fewer sets cannot work.'),
        ('Manufacturing', 'Compare the schedules', '#manufacturing',
         'On 150 simulated orders, scheduling the work with least slack first cut late deliveries from '
         'eight to two compared with the critical ratio rule. It required 2,205 more units of machine '
         'overtime, failing the condition we set before the test.'),
        ('Coastal oceanography', 'Examine the tide gauges', '#coastal',
         'Combining two gauges beat Atlantic City alone at picking times of rapid water-level change '
         'at Lewes. In a second sample, Cape May alone had the strongest average. The measurements '
         'cannot establish what caused the changes.'),
    ]
    sections(pdf, 184, 113, studies)


def build():
    fonts()
    os.environ['SOURCE_DATE_EPOCH'] = str(int(DATE.timestamp()))
    pdf = Canvas(str(PUBLIC / 'downloads/report.pdf'), pagesize=letter, invariant=True, pageCompression=True)
    pdf.setAuthor('Grokagora')
    pdf.setCreator('Grokagora')
    pdf.setTitle(f'Grokagora research results | {DATE:%d %B %Y}')
    pdf.setSubject('Simulation benchmarks, whale-call timing and findings across seven fields')
    robotics(pdf)
    acoustics(pdf)
    other_fields(pdf)
    pdf.save()


if __name__ == '__main__':
    build()
