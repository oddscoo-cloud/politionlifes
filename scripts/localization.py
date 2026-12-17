"""Run against a local build with Playwright and Chromium."""
import os
from shutil import which
from playwright.sync_api import sync_playwright

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path=which('chromium'))
    page = browser.new_page(viewport={'width': 360, 'height': 800})
    page.set_default_timeout(5000)
    page.goto(os.getenv('GAME_URL', 'http://127.0.0.1:5199/'))
    page.locator('.landing').wait_for()
    assert page.locator('html').get_attribute('lang') == 'en'

    def check_languages():
        menu = page.locator('.language-select')
        for lang in ['ru','hi','es','pt','de','fr','ar','ko','ja','zh','en']:
            menu.select_option(lang)
            page.wait_for_function('l=>document.documentElement.lang===l',arg=lang)
            assert page.locator('html').get_attribute('dir') == ('rtl' if lang=='ar' else 'ltr')
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), lang
            if lang!='ru':
                missed = page.evaluate(r"""()=>Array.from(document.querySelectorAll('body *:not(bdi,script,noscript,option[lang])'))
                  .flatMap(e=>e.closest('.language-select')?[]:[...e.childNodes])
                  .filter(n=>n.nodeType===3 && /[а-яё]/i.test(n.data)).map(n=>n.data)""")
                assert not missed,(lang,missed)
    check_languages()
    page.locator('.landing button').first.click()
    page.locator('input[name=name]').fill('Бюджет')
    page.locator('.promise-picker button').click()
    check_languages()
    assert page.locator('input[name=name]').input_value()=='Бюджет'
    assert page.locator('input:checked').count()==3
    page.locator('button[type=submit]').click()
    page.locator('.choice-card').first.wait_for()
    saved = page.evaluate("localStorage.getItem('beyond-president-save-v2')")
    check_languages()
    assert page.evaluate("localStorage.getItem('beyond-president-save-v2')")==saved
    page.locator('.language-select').select_option('ar')
    page.wait_for_selector('html[lang=ar]')
    page.reload()
    page.locator('.landing button').first.click()
    assert page.locator('html').get_attribute('lang')=='ar'
    assert page.locator('h1 bdi').inner_text()=='Бюджет'
    browser.close()
