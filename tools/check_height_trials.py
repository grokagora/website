"""Check the height challenge with Playwright WebKit against a served build."""
import json
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

REPORT = Path(__file__).resolve().parents[1] / 'public/results/replicate/challenge.json'
METHODS = {'frozen': 'Fixed', 'adaptive': 'Adjusted', 'control': 'Fixed'}


def check_trial(page, case, method):
    run = case[method]
    lift = f"{METHODS[method]} {run['carry_cm']:g} cm"
    target = 'Target missed' if run['final_error_cm'] >= 5 else (
        'Target reached' if run['contact_sample'] else 'Clean placement')
    contact = 'Divider contact detected' if run['contact_sample'] else 'No contact detected'
    details = [f"Seed {case['seed']}", lift, f"{run['final_error_cm']:.3f} cm", target, contact]
    selected = page.locator('#runs input:checked')
    label = selected.get_attribute('aria-label')
    visible = page.locator('#trial-detail').inner_text()
    for part in details:
        assert part in label and part in visible, (case['wall_mm'], method, part, label, visible)


def check_keyboard(page, report):
    height = page.locator('#height')
    height.press('Home')
    for i, wall in enumerate(report['walls_mm']):
        if i:
            height.press('ArrowRight')
        cases = [case for case in report['trials'] if case['wall_mm'] == wall]
        trials = [(case, method) for method in METHODS for case in cases]
        expect(page.get_by_role('radio')).to_have_count(len(trials))
        height.press('Tab')
        # Reverse each pass so changing height must keep the previous seed and method.
        if i % 2:
            trials.reverse()
        for j, (case, method) in enumerate(trials):
            if j:
                page.keyboard.press('ArrowLeft' if i % 2 else 'ArrowRight')
            expect(page.locator('#runs input:checked')).to_be_focused()
            check_trial(page, case, method)
        page.keyboard.press('Shift+Tab')
        expect(height).to_be_focused()


def check_touch(page, report):
    cases = [case for case in report['trials'] if case['wall_mm'] == 205]
    for width, height in ((320, 568), (360, 700), (375, 812), (801, 820)):
        page.set_viewport_size({'width': width, 'height': height})
        first = page.get_by_role('radio').first
        first.evaluate("el => el.scrollIntoView({block: 'center'})")
        first.tap()
        check_trial(page, cases[0], 'frozen')
        expect(first).to_be_in_viewport(ratio=1)
        expect(page.locator('#trial-detail')).to_be_in_viewport(ratio=1)
        for i, method in enumerate(METHODS):
            mark = page.locator('.run').nth(i).get_by_role('radio').last
            mark.tap()
            check_trial(page, cases[-1], method)
            expect(page.locator('#trial-detail')).to_be_in_viewport(ratio=1)
            box = mark.bounding_box()
            assert min(box['width'], box['height']) >= 32, box
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width


if __name__ == '__main__':
    origin = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3030'
    report = json.loads(REPORT.read_bytes())
    with sync_playwright() as runtime, runtime.webkit.launch() as browser:
        for check in (check_keyboard, check_touch):
            page = browser.new_page(has_touch=check is check_touch)
            page.goto(origin + '/results/replicate/#heights', wait_until='domcontentloaded')
            expect(page.locator('#height')).to_be_enabled()
            check(page, report)
            page.close()
    print('All 216 trial readouts, keyboard navigation and touch layouts passed.')
