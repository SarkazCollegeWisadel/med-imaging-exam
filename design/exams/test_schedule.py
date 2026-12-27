"""Exercise the actual desk at simulated instants. No calendar or user storage required."""
from datetime import datetime, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
import unittest

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[2]
HUB = "learn/index.html"
PLAN = "learn/december.html"
EXTRA = "supplement/index.html"
NOW = "2026-12-20T23:30:00"
KEYS = ["xigai", "psych", "premed", "oral-finals", "diagnostics-finals"]
ENDS = ["2026-12-22T14:00:00", "2026-12-25T12:00:00", "2026-12-29T14:00:00",
        "2027-01-04T10:30:00", "2027-01-08T10:30:00"]
PAST = ["patho", "imaging", "epi", "pharm", "dental-materials"]


def instant(s):
    return datetime.fromisoformat(s + "+08:00")


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class ExamDeskTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=ROOT))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}/"
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def page(self, url=HUB, when=NOW, zone="Asia/Shanghai", width=390, running=False, blocked=False):
        p = self.browser.new_page(timezone_id=zone, viewport={"width": width, "height": 844},
                                  reduced_motion="reduce")
        self.addCleanup(p.close)
        errors = []
        p.on("pageerror", lambda error: errors.append(error.stack or str(error)))
        self.addCleanup(self.assertEqual, errors, [])
        if blocked:
            p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
        p.set_default_timeout(5000)
        if running:
            p.clock.install(time=instant(when) - timedelta(minutes=1))
            p.clock.pause_at(instant(when))
        else:
            p.clock.set_fixed_time(instant(when))
        self.assertEqual(p.goto(self.base + url).status, 200)
        return p

    def jump(self, p, when, event="pageshow"):
        p.clock.set_fixed_time(instant(when))
        p.evaluate("e => window.dispatchEvent(new Event(e))", event)

    def keys(self, p, selector):
        return p.locator(selector).evaluate_all("nodes => nodes.map(n=>n.dataset.exam || n.id)")

    def assert_hub(self, p, n):
        self.assertEqual(self.keys(p, "#exam-upcoming > li"), KEYS[n:])
        self.assertEqual(p.locator("#exam-ended > li").count(), 8+n)
        self.assertEqual(self.keys(p, "#main-groups > .subject-drawer"), KEYS[n:])
        self.assertEqual(self.keys(p, "#done-subjects > .archive-jar"), KEYS[:n][::-1]+PAST)
        self.assertEqual(p.locator("#done-subjects a[href*='supplement/index.html#']").count(), min(3,n))
        self.assertEqual(p.locator("#done-extras #supplement-project").count(), int(n >= 3))
        self.assertEqual(p.locator("#exam-done-fold #dec-plan-link").count(), int(n >= 3))
        self.assertEqual(self.keys(p, "#short-route > p[data-exam]:not([hidden])"),
                         KEYS[n:3] if n < 3 else KEYS[:3])
        self.assertEqual(p.locator("#main-groups").is_visible(), n < 5)
        self.assertEqual(p.locator("#exam-upcoming li, #exam-ended li").count(), 13)
        self.assertFalse(p.evaluate("document.documentElement.scrollWidth > innerWidth"))

    def test_publish_endpoints_and_return_to_foreground(self):
        p = self.page(HUB+"#exam-board", width=320)
        self.assertTrue(p.is_visible("#exam-upcoming"))
        self.assert_hub(p, 0)
        for i, end in enumerate(ENDS):
            with self.subTest(course=KEYS[i]):
                self.jump(p, end, "focus")
                self.jump(p, end)
                self.assert_hub(p, i+1)
        self.assertEqual(p.get_attribute("#resume-link", "href"), "#done-subjects-box")
        p.click("#resume-link")
        self.assertTrue(p.is_visible("#done-subjects"))
        self.jump(p, NOW)
        self.assert_hub(p, 0)

    def test_course_times_equal_board_and_lab_is_separate(self):
        p = self.page()
        for key, path in [("imaging", "guide.html"), ("pharm", "pharm/guide/index.html"),
                          ("patho", "patho/index.html"), ("oral-finals", "oral-finals/plan.html"),
                          ("diagnostics-finals", "diagnostics-finals/plan.html")]:
            with self.subTest(course=key):
                selector = f'#exam-board li[data-exam="{key}"]'
                start = p.get_attribute(selector+" time", "datetime")
                end = p.get_attribute(selector, "data-end")
                other = self.page(path)
                stamp = other.locator("time[data-end]")
                self.assertEqual(stamp.get_attribute("datetime"), start)
                self.assertEqual(stamp.get_attribute("data-end"), end)
                self.assertIn("北京时间", stamp.text_content())

    def test_beijing_date_in_foreign_time_zones(self):
        for zone in ("Asia/Tokyo", "America/Los_Angeles"):
            with self.subTest(zone=zone):
                p = self.page(when="2026-12-21T23:59:59", zone=zone)
                badge = "#dec26-x-exam .exam-countdown"
                self.assertEqual(p.text_content(badge), "明天")
                self.jump(p, "2026-12-22T00:00:00")
                self.assertEqual(p.text_content(badge), "今天 12:30")
                self.jump(p, "2026-12-22T12:30:00")
                self.assertEqual(p.text_content(badge), "进行中")
                self.jump(p, ENDS[0])
                self.assert_hub(p, 1)
                self.jump(p, "2027-01-03T23:59:59")
                self.assertEqual(p.text_content("#oral-theory-exam .exam-countdown"), "明天")
                self.jump(p, "2027-01-04T00:00:00")
                self.assertEqual(p.text_content("#oral-theory-exam .exam-countdown"), "今天 08:30")

    def test_hub_skips_only_an_early_incoming_transition(self):
        # A streamed navigation can reveal the hub before the initial question
        # is parsed. WebKit on Windows crashed when returning from rapid.html.
        p = self.page("premed/rapid.html?set=focus", "2026-12-27T19:00:00", width=768)
        probe = """<script>
          window.skipped = [];
          window.simulateReveal = () => {
            const event = new Event("pagereveal");
            let reject;
            event.viewTransition = {
              ready: new Promise((_, fail) => { reject = fail; }),
              skipTransition() {
                skipped.push(document.readyState);
                reject(new DOMException("Transition skipped", "AbortError"));
              }
            };
            dispatchEvent(event);
          };
          dispatchEvent(new Event("pagereveal"));
          simulateReveal();
        </script>"""
        html = (ROOT / HUB).read_text(encoding="utf-8").replace("</head>",probe+"</head>",1)
        p.route(self.base+HUB, lambda route: route.fulfill(content_type="text/html; charset=utf-8", body=html))
        p.click(".desk-back")
        p.wait_for_selector("#v-prompt")
        p.evaluate("simulateReveal()")
        self.assertEqual(p.evaluate("window.skipped"), ["loading"])
        p.click("#v-options button:last-child")
        self.assertEqual(p.inner_text("#v-status"), "选对了。")

    def test_video_priority_and_archive_without_reload(self):
        p = self.page(HUB, "2026-12-29T13:59:59", "America/Toronto", 390, running=True)
        p.click("#v-options button")
        self.assertTrue(p.is_visible("#v-answer"))
        p.clock.run_for(1001)
        self.assertFalse(p.is_visible("#video"))
        self.assertTrue(p.is_visible("#resume-link"))
        self.assertEqual(p.get_attribute("#resume-link", "href"), "../oral-finals/index.html")
        p.click("#done-subjects-box > summary")
        p.click('#done-subjects [data-exam="premed"] > summary')
        p.click('#done-subjects a[href$="premed/index.html#video"]')
        self.assertEqual(p.inner_text('#v-review'), "回练 1 项")
        self.assertTrue(p.is_visible("#v-prompt"))
        agenda = self.page(PLAN, "2026-12-27T20:00:00")
        self.assertTrue(agenda.is_visible("#dec-video a"))
        self.assertEqual(agenda.get_attribute("#dec-video a", "href"), "../premed/index.html#video")
        self.jump(agenda, "2026-12-29T12:30:00")
        self.assertFalse(agenda.is_visible("#dec-video"))
        self.assertEqual(agenda.inner_text("#dec-title"), "考试中")
        self.jump(agenda, ENDS[2])
        self.assertEqual(agenda.inner_text("#dec-title"), "考试已结束")

    def test_cross_end_by_timer_without_reload(self):
        for url in (HUB, PLAN, EXTRA):
            with self.subTest(page=url):
                p = self.page(url, "2026-12-22T13:59:59", "Asia/Tokyo", 1280, running=True)
                p.clock.run_for(999)
                if url == HUB:
                    self.assert_hub(p, 0)
                    self.assertIn("进行中", p.inner_text("#exam-next"))
                elif url == PLAN:
                    self.assertEqual(p.inner_text("#dec-title"), "考试中")
                else:
                    self.assertTrue(p.is_visible("#xigai"))
                p.clock.run_for(1)
                if url == HUB:
                    self.assert_hub(p, 1)
                    self.assertEqual(p.get_attribute("#resume-link", "href"), "../psych/rapid.html")
                elif url == PLAN:
                    self.assertEqual(p.inner_text("#dec-title"), "考试已结束")
                    self.assertEqual(self.keys(p, "#plan-ended [data-exam]"), KEYS[:1])
                else:
                    self.assertEqual(self.keys(p, "#supplement-ended section"), KEYS[:1])
                    self.assertFalse(p.is_visible("#xigai"))

    def test_plan_and_supplement_move_only_completed_courses(self):
        p = self.page(PLAN)
        s = self.page(EXTRA)
        for i, when in enumerate([NOW, *ENDS[:3], NOW]):
            n = i % 4
            self.jump(p, when)
            self.jump(s, when)
            self.assertEqual(self.keys(p, "#plan-links [data-exam]"), KEYS[n:3])
            self.assertEqual(self.keys(p, "#plan-ended [data-exam]"), KEYS[:n][::-1])
            self.assertEqual(p.is_visible("#plan-links"), n < 3)
            self.assertEqual(p.locator("#plan-ended #plan-extras").count(), int(n == 3))
            self.assertEqual(self.keys(s, "#supplement-active section"), KEYS[n:3])
            self.assertEqual(self.keys(s, "#supplement-ended section"), KEYS[:n][::-1])
            self.assertEqual(s.is_visible("#supplement-archive"), n > 0)
        s = self.page(EXTRA+"#xigai", ENDS[0])
        self.assertTrue(s.is_visible("#supplement-ended #xigai .start"))
        s.click("#xigai .start")
        self.assertEqual(s.get_attribute("body", "data-rapid-area"), "supplement")

    def test_search_and_separate_lab_with_storage_blocked(self):
        p = self.page(when=ENDS[0], blocked=True)
        self.assertEqual(p.get_attribute("#resume-link", "href"), "../psych/rapid.html")
        for query, name in (("切片", "patho"), ("习概", "xigai")):
            p.fill("#search", query)
            self.assertTrue(p.is_visible(f'#done-subjects [data-exam="{name}"] a'))
            self.assertFalse(p.is_visible("#main-groups"))
            p.click("#clear")
            self.assertEqual(self.keys(p, "#main-groups > details"), KEYS[1:])
        self.assertEqual(p.locator('#main-groups a[href$="/labs.html"]').count(), 0)
        self.assertEqual(p.locator('#done-subjects a[href$="/labs.html"]').count(), 1)

    def test_transfer_after_live_archive_and_reload(self):
        p = self.page(when=NOW)
        for step in range(2):
            if step:
                p.reload()
            else:
                self.jump(p, ENDS[0])
            # Keep the test receipt inside this disposable browser context.
            p.evaluate("Object.defineProperty(navigator,'clipboard',{value:undefined})")
            if not p.is_visible(".transfer-toggle"):
                p.click("[data-desk-menu-toggle]")
            p.click(".transfer-toggle")
            p.select_option('#study-transfer select[aria-label="资料"]', label="补充练习 · 习概")
            p.click('#study-transfer button[type="submit"]')
            p.click("#study-transfer [data-code]")
            code = p.input_value("#study-transfer textarea")
            self.assertTrue(code.startswith("STUDY-DESK/1\n"))
            self.assertIn("/supplement/index.html#xigai", code)

    def test_archived_resume_keeps_original_marks_and_question(self):
        p = self.page("psych/rapid.html", ENDS[0])
        p.click('[data-letter="A"]')
        p.click("#star")
        p.click("#next")
        second = p.inner_text("#stem")
        p.click(".desk-back")
        self.assertEqual(p.get_attribute("#resume-link", "href"), "../psych/rapid.html")
        self.jump(p, ENDS[1])
        self.assertEqual(p.get_attribute("#resume-link", "href"), "../premed/index.html#video")
        self.assertTrue(p.is_visible("#v-prompt"))
        self.assertTrue(p.is_visible('#video a[href="../premed/rapid.html?set=focus"]'))
        p.click("#done-subjects-box > summary")
        self.assertEqual(p.get_attribute("#archived-resume", "href"), "../psych/rapid.html")
        p.click("#archived-resume")
        self.assertEqual(p.inner_text("#stem"), second)
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")
        self.assertEqual(p.inner_text("#marked"), "已标记 1")


if __name__ == "__main__":
    unittest.main()
