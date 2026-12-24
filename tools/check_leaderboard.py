"""Check the layout and comparison controls against a served build in WebKit."""
import sys

from playwright.sync_api import expect, sync_playwright


def check_layout(page, layout, counts, travel):
    expect(page.locator('#pair-layout')).to_have_text(layout)
    expect(page.locator('#travel-counts dd')).to_have_text([str(n) for n in counts])
    expect(page.locator('#distance')).to_contain_text(travel)
    if layout == 'All placements':
        expect(page.locator('#significance')).to_contain_text('Holm')
    else:
        expect(page.locator('#significance')).not_to_contain_text('Holm')


def check(page, url):
    page.goto(url + '?suite=stress&split=1&pair=1#leaderboard')
    check_layout(page, 'Diagonal', (16, 0, 32), '0.087 cm farther')
    layout = page.locator('#split-choice')
    layout.press('ArrowUp')
    layout.press('Enter')
    check_layout(page, 'Straight', (36, 0, 12), '0.330 cm less')
    layout.press('Home')
    layout.press('Enter')
    check_layout(page, 'All placements', (52, 0, 44), '0.122 cm less')

    page.goto(url + '?suite=stress&split=1#leaderboard')
    check_layout(page, 'Diagonal', (0, 0, 48), '0.588 cm farther')
    page.locator('#comparison-choice').press('End')
    page.locator('#comparison-choice').press('Enter')
    check_layout(page, 'Diagonal', (48, 0, 0), '1.921 cm less')

    page.goto(url + '?suite=bypass&split=4&pair=1#leaderboard')
    expect(page.locator('#outcomes')).to_contain_text('0 of 8')
    expect(page.locator('#travel-counts')).to_be_hidden()
    page.locator('[data-suite=bypass]').click()
    expect(page.locator('#travel-counts')).to_be_visible()
    expect(page.locator('#outcomes')).to_contain_text('48 of 48')


if __name__ == '__main__':
    origin = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:3030'
    with sync_playwright() as runtime, runtime.webkit.launch() as browser:
        for width in (375, 1280):
            page = browser.new_page(viewport={'width': width, 'height': 900})
            check(page, origin + '/results/')
            page.close()
    print('Paired comparisons passed layout, keyboard, shared link and reset checks.')
