"""Run with python design/december/test_navigation.py and Playwright Chromium installed."""

import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class CourseNavigation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = Path(__file__).resolve().parents[2]
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=root))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        cls.addClassCleanup(server.server_close)
        cls.addClassCleanup(server.shutdown)
        cls.base = f"http://127.0.0.1:{server.server_port}/"
        api = sync_playwright().start()
        cls.addClassCleanup(api.stop)
        cls.browser = api.chromium.launch()
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        page = self.browser.new_page(viewport={"width": 390, "height": 780}, has_touch=True)
        self.addCleanup(page.close)
        self.page = page
        self.errors = []
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        page.set_default_timeout(3500)

    def tearDown(self):
        self.assertEqual(self.errors, [])

    def check_panel(self, name):
        page = self.page
        page.wait_for_selector(f'#{name}-tab[aria-selected="true"][tabindex="0"]')
        self.assertEqual(page.locator('[role=tab][aria-selected="true"]').count(), 1)
        self.assertEqual(page.locator('[role=tabpanel]:visible').count(), 1)
        self.assertTrue(page.is_visible('#' + name))

    def test_tabs_keep_question_and_draft(self):
        p = self.page
        p.goto(self.base + "xigai/?unit=1")
        p.tap("#note-panel summary")
        p.fill("#draft", "one thought")
        p.tap("#reveal")
        p.tap("#outline-tab")
        self.check_panel("outline")
        p.keyboard.press("2")  # Must not grade a hidden card.
        p.tap("#practice-tab")
        self.check_panel("practice")
        self.assertTrue(p.is_visible("#back"))
        self.assertEqual(p.input_value("#draft"), "one thought")
        self.assertNotIn("one thought", p.evaluate("JSON.stringify(history.state)"))
        p.go_back()
        self.check_panel("outline")
        p.go_forward()
        self.check_panel("practice")
        p.focus("#practice-tab")
        p.keyboard.press("ArrowRight")
        self.check_panel("outline")
        p.keyboard.press("Home")
        self.check_panel("practice")
        self.assertEqual(p.inner_text("#pos"), "1 / 2")

    def test_lesson_history_and_deep_links(self):
        p = self.page
        p.goto(self.base + "xigai/?unit=1")
        first = p.inner_text("#stem")
        p.click("#outline-tab")
        p.click("#topic-2 summary")
        p.click('[data-practice="2"]')
        second = p.inner_text("#stem")
        self.assertNotEqual(first, second)
        p.go_back()
        self.assertEqual(p.inner_text("#stem"), first)
        p.go_forward()
        self.assertEqual(p.inner_text("#stem"), second)
        p.goto(self.base + "xigai/#topic-3")
        self.check_panel("outline")
        p.tap('[data-practice="3"]')
        self.assertTrue(p.url.endswith("?unit=3"))
        p.reload()
        self.check_panel("practice")

    def test_interrupted_transitions(self):
        p = self.page
        p.goto(self.base + "xigai/?unit=1")
        p.evaluate("""for(let i=0;i<12;i++){
            document.querySelector('#outline-tab').click();
            document.querySelector('#practice-tab').click();
        }""")
        self.check_panel("practice")
        for path in ("xigai/", "psych/final.html", "premed/final.html"):
            with self.subTest(path=path):
                p.goto(self.base + path + "?unit=1")
                p.evaluate("""async () => {
                    document.querySelector('#note-panel summary').click();
                    document.querySelector('#next').click();
                    await Promise.allSettled(document.getAnimations().map(a => a.finished));
                }""")
                self.assertFalse(p.is_visible("#draft"))
                p.tap('nav.desk-segment a[href="#practice"]')
                self.assertEqual(p.inner_text("#pos"), "2 / 2")
        p.emulate_media(reduced_motion="reduce")
        p.goto(self.base + "xigai/?unit=1")
        p.tap("#outline-tab")
        self.check_panel("outline")
        self.assertEqual(p.evaluate("document.querySelector('#outline').getAnimations().length"), 0)


if __name__ == "__main__":
    unittest.main()
