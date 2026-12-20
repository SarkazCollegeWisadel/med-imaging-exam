"""Run with Python and Playwright Chromium from the repository root."""
import json
import re
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BANKS = {k: json.loads((ROOT / k / "rapid.json").read_text(encoding="utf-8"))
         for k in ("xigai", "psych", "premed")}


class SourceTest(unittest.TestCase):
    def test_papers_and_rounds(self):
        expected = {"xigai": (351, 306, 3), "psych": (232, 225, 347), "premed": (262, 231, 125)}
        files = json.loads((ROOT / "design/pages-manifest.json").read_text(encoding="utf-8"))
        rapid = [v["path"] for v in files["med_imaging_exam"] if v["pageId"].endswith("-rapid")]
        self.assertCountEqual(rapid, [k + "/rapid.html" for k in BANKS])
        for name, data in BANKS.items():
            with self.subTest(name=name):
                raw = (ROOT / name / "rapid.html").read_text(encoding="utf-8")
                inline = re.search(r'<script id="rapid-data" type="application/json">(.*?)</script>', raw, re.S)
                self.assertEqual(json.loads(inline[1]), data)
                ids = {}
                extra = 0
                families = set()
                for paper in data["papers"]:
                    for q in paper["items"]:
                        ident = paper["id"] + ":" + q["n"]
                        self.assertNotIn(ident, ids)
                        ids[ident] = q
                        if paper.get("extra"):
                            extra += 1
                        else:
                            families.add(q.get("same", ident))
                        self.assertTrue(q["q"].strip())
                        self.assertTrue(q.get("a") or q["proof"] in ("hold", "dispute"))
                        self.assertFalse({"points", "choice", "credited", "student", "cookie", "icon"} & q.keys())
                        if q.get("o") and q.get("a"):
                            self.assertTrue(all(q["o"]))
                            self.assertEqual("".join(sorted(set(q["a"]))), q["a"])
                            self.assertTrue(set(q["a"]) <= set("ABCDE"[:len(q["o"])]))
                            self.assertEqual(len(q["a"]) > 1, q["type"] == "多选")
                        if "link" in q:
                            self.assertTrue(q["link"][1].startswith("https://"))
                self.assertEqual((len(ids)-extra, len(families), extra), expected[name])
                schedule = [i for r in data["rounds"] for i in r["items"]]
                self.assertCountEqual([ids[i].get("same", i) for i in schedule],
                                      [i for i in ids if "same" not in ids[i]])
                pairs = data["contrasts"]
                self.assertEqual(len(pairs), {"xigai": 1, "psych": 4, "premed": 11}[name])
                for a, b in pairs:
                    self.assertNotIn("same", ids[a])
                    self.assertNotIn("same", ids[b])
                    self.assertEqual(re.sub(r"[\W_]", "", ids[a]["q"]), re.sub(r"[\W_]", "", ids[b]["q"]))
                    self.assertNotEqual(sorted(ids[a]["o"]), sorted(ids[b]["o"]))
                for q in ids.values():
                    if "same" in q:
                        self.assertEqual(self.text_answer(ids[q["same"]]), self.text_answer(q))

    @staticmethod
    def text_answer(row):
        if "o" not in row:
            return row["a"]
        return sorted(re.sub(r"[\W_]", "", row["o"][ord(k)-65]) for k in row["a"])


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class RapidTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=ROOT))
        cls.base = f"http://127.0.0.1:{server.server_port}/"
        threading.Thread(target=server.serve_forever, daemon=True).start()
        cls.addClassCleanup(server.server_close)
        cls.addClassCleanup(server.shutdown)
        api = sync_playwright().start()
        cls.addClassCleanup(api.stop)
        cls.browser = api.chromium.launch()
        cls.addClassCleanup(cls.browser.close)

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True,
                                          reduced_motion="reduce")
        self.page.set_default_timeout(4000)
        self.errors = []
        self.page.on("pageerror", lambda err: self.errors.append(str(err)))
        self.addCleanup(self.page.close)

    def tearDown(self):
        self.assertFalse(self.errors)

    def visit(self, course, suffix=""):
        p = self.page
        p.goto(self.base + course + "/rapid.html" + suffix)
        self.assertTrue(p.is_visible("#question"))
        self.assertFalse(p.is_visible("#error"))
        self.assertFalse(p.is_checked("#auto"))
        self.assertTrue(p.evaluate("document.documentElement.scrollWidth <= innerWidth"))

    def test_retry_resume_and_isolation(self):
        p = self.page
        self.visit("psych")
        self.assertIn("死记硬背", p.inner_text("#stem"))
        p.tap('[data-letter=A]')
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")
        self.assertFalse(p.is_visible("#answer"))
        p.tap('[data-letter=E]')
        self.assertEqual(p.inner_text("#record"), "提示后答对")
        p.tap("#star")
        p.tap("#next")
        second = p.inner_text("#stem")
        self.visit("premed")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        p.tap(".desk-back")
        self.assertEqual(p.get_attribute("#resume-link", "href"), "../premed/rapid.html")
        self.visit("psych")
        self.assertEqual(p.inner_text("#stem"), second)
        p.tap("#wrong")
        self.assertFalse(p.is_visible("#feedback"))
        p.keyboard.press("e")
        self.assertEqual(p.inner_text("#record"), "独立答对")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        p.tap("#next")
        self.assertTrue(p.is_visible("#finish"))
        p.tap("#back")
        self.assertEqual(p.inner_text("#stem"), second)

    def test_multi_in_both_orders(self):
        p = self.page
        self.visit("xigai", "?paper=w2&n=1")
        for letter in "ABD":
            p.keyboard.press(letter)
        p.tap("#check")
        self.assertIn("少选了 E", p.inner_text("#verdict"))
        self.assertEqual(p.locator('#choices [aria-pressed="true"]').count(), 3)
        p.tap('[data-letter=C]')
        p.tap("#check")
        self.assertIn("C 多选了", p.inner_text("#verdict"))
        p.tap("#reveal")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")
        p.tap("#source summary")
        p.tap("#twins button")
        self.assertIn("第 8 题", p.inner_text("#number"))
        source = next(x for x in BANKS["xigai"]["papers"] if x["id"] == "w1")["items"][7]
        for k in source["a"]:
            p.keyboard.press(k)
        p.tap("#check")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")

    def test_variants_keep_separate_grading_and_records(self):
        p = self.page
        self.visit("premed", "?set=contrast")
        self.assertEqual(p.inner_text("#position"), "1 / 22")
        stem = p.inner_text("#stem")
        for letter in "ACDE":
            p.keyboard.press(letter)
        p.tap("#check")
        self.assertIn("C 多选了", p.inner_text("#verdict"))
        p.tap("#source summary")
        p.locator("#twins button", has_text="换一版").tap()
        self.assertEqual(p.inner_text("#position"), "2 / 22")
        self.assertEqual(p.inner_text("#stem"), stem)
        self.assertEqual(p.inner_text("#record"), "")
        for letter in "ACDE":
            p.keyboard.press(letter)
        p.tap("#check")
        self.assertEqual(p.inner_text("#record"), "独立答对")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")
        p.tap("#wrong")
        self.assertIn("无关", p.inner_text("[data-letter=C]"))
        self.visit("premed", "?paper=ppt6&n=P59")
        p.tap("[data-letter=B]")
        self.assertIn("不判分", p.inner_text("#verdict"))
        self.assertIn("B（组氨酸）", p.inner_text("#explanation"))
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")

    def test_removed_grade_and_merged_source_resume(self):
        p = self.page
        self.visit("premed")
        p.evaluate("""() => localStorage.setItem('study-desk:rapid:premed:1', JSON.stringify({
            track:'paper/ppt6', cursors:{'paper/ppt6':'ppt6:P59'},
            records:{'ppt6:P59':'wrong'}, wrong:['ppt6:P59'], marked:['ppt6:P59']
        }))""")
        p.reload()
        self.assertIn("P59", p.inner_text("#number"))
        self.assertEqual(p.inner_text("#record"), "")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        self.assertEqual(p.inner_text("#marked"), "已标记 1")
        p.evaluate("""() => localStorage.setItem('study-desk:rapid:psych:1', JSON.stringify({
            track:'plan', cursors:{plan:'b:5（2）'}, records:{'b:5（2）':'right'}
        }))""")
        self.visit("psych")
        self.assertIn("42（2）", p.inner_text("#number"))
        self.assertEqual(p.inner_text("#record"), "独立答对")

    def test_self_check_and_source(self):
        p = self.page
        self.visit("premed", "?paper=w1&n=23")
        self.assertIn("待核", p.inner_text("#proof"))
        p.tap('[data-letter=A]')
        self.assertIn("暂不判分", p.inner_text("#verdict"))
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        self.visit("premed", "?paper=ppt6&n=P57")
        p.tap("#reveal")
        self.assertIn("课件原标 D", p.inner_text("#explanation"))
        self.assertEqual(p.locator(".is-correct").count(), 0)
        self.visit("psych", "?paper=cases")
        p.fill("#draft", "my scratchpad")
        p.tap("#reveal")
        p.tap("#next")
        self.assertEqual(p.input_value("#draft"), "")
        p.tap("#prev")
        self.assertEqual(p.input_value("#draft"), "my scratchpad")
        self.assertNotIn("my scratchpad", p.evaluate("JSON.stringify(localStorage)"))

    def test_find_and_move_between_sets(self):
        p = self.page
        self.visit("psych")
        p.tap("#focus-set")
        self.assertEqual(p.inner_text("#position"), "1 / 42")
        p.tap("#back")
        p.tap("#pick")
        p.tap("[data-view=find]")
        p.fill("#find-question", "熊掌 不可")
        p.tap("#menu .hit:first-child")
        self.assertIn("鱼和熊掌", p.inner_text("#stem"))
        p.tap("#back")
        p.tap("#pick")
        p.tap("[data-view=sheet]")
        p.locator(".sheet").first.locator("button").last.tap()
        self.assertEqual(p.inner_text("#next"), "下一组")
        p.tap("#next")
        self.assertEqual(p.inner_text("#position"), "1 / 7")
        p.tap("#prev")
        self.assertEqual(p.inner_text("#position"), "10 / 10")

    def test_type_links_and_class_shortcuts(self):
        p = self.page
        self.visit("xigai")
        for name, count in [("single", 172), ("multi", 99), ("fill", 15)]:
            p.tap(f'[data-track="{name}"]')
            self.assertEqual(p.inner_text("#position"), f"1 / {count}")
            self.assertEqual(p.get_attribute(f'[data-track="{name}"]', "aria-current"), "page")
            p.tap("#pick")
            p.tap("[data-view=sheet]")
            p.locator(".sheet button").last.tap()
            self.assertEqual(p.inner_text("#position"), f"{count} / {count}")
            if name != "fill":
                self.assertIn("专题六", p.inner_text("#number"))
        p.fill("#draft", "仅在当前页")
        p.tap("#star")
        p.tap("#marked")
        self.assertEqual(p.input_value("#draft"), "仅在当前页")
        p.tap("#back")
        p.tap('[data-track=fill]')
        self.assertEqual(p.input_value("#draft"), "仅在当前页")
        p.tap("#focus-set")
        p.wait_for_url("**/xigai/quiz.html#fill")
        self.visit("xigai", "?set=judge")
        self.assertEqual(p.inner_text("#position"), "1 / 20")
        self.visit("psych", "?set=class")
        self.assertEqual(p.inner_text("#position"), "1 / 42")
        self.visit("premed", "?set=slides")
        self.assertEqual(p.inner_text("#position"), "1 / 101")

    def test_teacher_example_order_is_visual_not_pdf_extraction_order(self):
        p = self.page
        self.visit("psych", "?set=example")
        pairs = [("基本资料调查表", "调查法"), ("咨询师通过与其交流", "会谈法"),
                 ("咨询过程观察", "观察法"), ("SCL-90", "测验法")]
        for n, (prompt, expected) in enumerate(pairs, 1):
            self.assertTrue(p.inner_text("#stem").startswith(prompt))
            self.assertEqual(p.inner_text("#position"), f"{n} / 4")
            p.tap("#reveal")
            self.assertEqual(p.inner_text("#answer"), expected)
            self.assertIn("第 7 页", p.inner_text("#explanation"))
            self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
            p.tap("#next")
        self.assertTrue(p.is_visible("#finish"))

    def test_storage_failure_and_missing_key(self):
        p = self.page
        p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('disabled')}})")
        self.visit("xigai")
        self.assertTrue(p.is_visible("#storage"))
        p.tap("#reveal")
        self.assertEqual(p.inner_text("#record"), "看过答案")
        p.tap("#next")
        self.assertEqual(p.inner_text("#position"), "2 / 10")
        source = (ROOT / "xigai/rapid.html").read_text(encoding="utf-8")
        source = source.replace(',"a":"B"', '', 1)
        p.route("**/broken.html", lambda route: route.fulfill(content_type="text/html; charset=utf-8", body=source))
        p.goto(self.base + "broken.html")
        p.tap('[data-letter=C]')
        self.assertEqual(p.inner_text("#verdict"), "暂不判分")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")


if __name__ == "__main__":
    unittest.main()
