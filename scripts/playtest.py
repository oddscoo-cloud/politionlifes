"""Run against a local build with Python Playwright and Chromium installed."""
import os
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=which('chromium'))
    for width in (360, 1280):
        context = browser.new_context(viewport={'width': width, 'height': 800})
        page = context.new_page()
        page.add_init_script("localStorage.setItem('beyond-president-language','ru')")
        page.set_default_timeout(7000)
        errors = []
        page.on('pageerror', lambda error: errors.append(error))
        page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:5199/'))
        def fits():
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
        fits()
        page.locator('.landing button').first.click()
        fits()
        page.locator('input').first.fill('Ада')
        page.get_by_text('Выбрать медицину, работу и регионы', exact=True).click()
        page.locator('button[type=submit]').click()
        assert 'Надежда' in page.locator('.event-description').inner_text()
        assert page.locator('.choice-card').first.bounding_box()['y'] < 800
        assert page.locator('.report').evaluate('node=>node.open') == (width > 950)
        page.locator('.report summary').click()
        fits()
        page.locator('.report summary').click()
        page.locator('#theme-toggle').click()
        assert page.locator('html').get_attribute('data-theme') == 'dark'
        fits()
        for title in [
            'Верну рейс за первые сто дней', 'Предложить программу переобучения',
            'Подписать график', 'Опубликовать полный контекст', 'Создать фонд',
            'Провести встречу с проверкой',
        ]:
            page.locator('.choice-card').filter(has_text=title).click()
        page.get_by_text('Начать президентский срок', exact=True).click()
        page.locator('.agenda-option').first.wait_for()
        page.on('dialog', lambda dialog: dialog.accept())
        for month in range(48):
            page.wait_for_function(
                "m=>JSON.parse(localStorage.getItem('beyond-president-save-v2')).month===m",
                arg=month,
            )
            if month in (0, 12, 24, 36, 47):
                page.reload()
                page.get_by_text('Продолжить · Ада', exact=False).first.click()
            if month % 3 == 0:
                page.locator('.agenda-option:enabled').first.press('Enter')
            page.locator('.choice-card:enabled').first.wait_for()
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (width, month)
            page.locator('.choice-card:enabled').first.press('Enter')
        print(width, page.locator('.ending-page h1').inner_text())
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.get_by_text('Та же страна', exact=True).press('Enter')
        page.get_by_text('Последний автобус', exact=True).wait_for()
        page.get_by_text('На главный экран', exact=True).click()
        page.locator('.term-archive summary').click()
        assert 'Мои сроки · 1' in page.locator('.term-archive').inner_text()
        page.get_by_text('Очистить архив', exact=True).click()
        page.get_by_text('Мои сроки · 0', exact=True).wait_for()
        assert not errors, errors
        context.close()
    browser.close()
