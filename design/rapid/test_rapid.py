"""Run with Python and Playwright Chromium from the repository root."""
import json
import re
import threading
import unittest
from datetime import datetime
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BANKS = {k: json.loads((ROOT / k / "rapid.json").read_text(encoding="utf-8"))
         for k in ("xigai", "psych", "premed")}


class SourceTest(unittest.TestCase):
    def test_premed_video_matches_slides_and_homework(self):
        groups = json.loads((ROOT / "design/rapid/premed-video.json").read_text(encoding="utf-8"))
        payloads = []
        for name in ["learn/index.html", "premed/index.html"]:
            html = (ROOT / name).read_text(encoding="utf-8")
            payloads.append(json.loads(re.search('<script id="video-data" type="application/json">(.*?)</script>',html)[1]))
        self.assertEqual(payloads[0],payloads[1])
        first, bill = payloads[0][0]["items"][:2]
        row = next(p for p in BANKS["premed"]["papers"] if p["id"] == "w2")["items"][0]
        self.assertEqual(first["prompt"], row["q"])
        self.assertEqual(first["at"],"9.2 18:16")
        self.assertEqual(first["options"][0], "加强通风排毒")
        self.assertNotEqual(first["options"], row["o"])
        self.assertCountEqual(first["options"],row["o"])
        self.assertEqual(first["key"],"E")
        self.assertEqual(first["options"][4],row["o"][ord(row["a"])-65])
        self.assertEqual(bill["amounts"], [56000,44000])
        self.assertEqual(bill["at"], "9.1 25:51")
        all_q = [q for g in payloads[0] for q in g["items"]]
        self.assertEqual(len({q["id"] for q in all_q}), sum(len(g["items"]) for g in groups))
        self.assertEqual({q["at"][:3] for q in payloads[0][0]["items"]}, {"9.1","9.2","9.3"})
        notes = json.loads((ROOT / "design/rapid/premed-focus.json").read_text(encoding="utf-8"))
        chapter = {c["id"]:ch["number"] for ch in notes["chapters"] for c in ch["cards"]}
        self.assertEqual({chapter[q["topic"]] for q in payloads[0][1]["items"]},{1,4,5,6,7,14,15})
        self.assertEqual([len(g["items"]) for g in payloads[0][:2]],[6,8])
        self.assertTrue(all(q["kind"] in {"slide", "flash"} or not (q.get("options") or q.get("amounts")) for q in all_q))
        self.assertEqual(sum(bool(q.get("options")) for q in all_q),52)
        self.assertEqual(sum(len(q.get("also",[])) for q in all_q),4)
        self.assertNotIn("ppt6:P107", [q.get("ppt") for q in all_q])
        self.assertTrue(all(q.get("answer") or q.get("amounts") or q.get("table") for q in all_q))
        self.assertFalse(any(q.get("query","").startswith("paper=ppt") for q in all_q))
        for name in ["xigai/rapid.html", "psych/rapid.html", "supplement/premed.html"]:
            self.assertNotIn('id="video-data"', (ROOT / name).read_text(encoding="utf-8"))

    def test_premed_lecture_sources(self):
        notes = json.loads((ROOT / "design/rapid/premed-focus.json").read_text(encoding="utf-8"))
        original = {p["id"] + ":" + q["n"]: q for p in BANKS["premed"]["papers"] if not p.get("extra")
                    for q in p["items"]}
        guide = (ROOT / "premed/index.html").read_text(encoding="utf-8")
        cards = [c for ch in notes["chapters"] for c in ch["cards"]]
        self.assertEqual([ch["number"] for ch in notes["chapters"]], [1, 4, 5, 6, 7, 14, 15])
        self.assertEqual(len(cards), 75)
        self.assertEqual({c["at"].split()[0] for c in cards}, {"9.1", "9.2", "9.3"})
        for card in cards:
            self.assertEqual(guide.count('id="topic-' + card["id"] + '"'), 1)
            for row in card.get("table", []):
                self.assertEqual(len(row), len(card["table"][0]))
        mapped = [i for c in cards for i in c["items"]]
        reviews = [i for c in cards for i in c.get("review", [])]
        self.assertEqual((len(mapped), len(reviews)), (121, 12))
        self.assertCountEqual(re.findall('data-original="([^"]+)"', guide), mapped + reviews)
        groups = notes["rounds"]
        route = [i for r in groups for i in r["items"]]
        self.assertEqual(len(route), 71)
        self.assertTrue(set(route) <= set(mapped))
        self.assertEqual(len({original[i].get("same", i) for i in mapped + reviews}), len(mapped + reviews))
        self.assertTrue(all(original[i].get("o") and original[i]["proof"] in ("key", "mark") for i in mapped))
        self.assertTrue(all(not original[i].get("o") or original[i]["proof"] == "ref" for i in reviews))
        chapters = {i: ch["number"] for ch in notes["chapters"] for c in ch["cards"] for i in c["items"]}
        self.assertEqual({chapters[i] for i in groups[0]["items"]}, {1, 4, 5, 6, 7, 14, 15})
        for page in ["psych/rapid", "xigai/rapid", "supplement/premed", "supplement/xigai", "supplement/psych"]:
            self.assertNotIn('<script id="teacher-focus"', (ROOT / (page + ".html")).read_text(encoding="utf-8"))

    def test_papers_and_rounds(self):
        expected = {"xigai": (351, 306, 3), "psych": (232, 225, 347), "premed": (262, 231, 125)}
        files = json.loads((ROOT / "design/pages-manifest.json").read_text(encoding="utf-8"))
        rapid = [v["path"] for v in files["med_imaging_exam"] if v["pageId"].endswith("-rapid")]
        self.assertCountEqual(rapid, [k + "/rapid.html" for k in BANKS])
        extra_pages = [v["path"] for v in files["med_imaging_exam"] if v["pageId"].startswith("supplement-")]
        self.assertCountEqual(extra_pages, ["supplement/index.html"] + ["supplement/" + k + ".html" for k in BANKS])
        for name, data in BANKS.items():
            with self.subTest(name=name):
                raw = (ROOT / name / "rapid.html").read_text(encoding="utf-8")
                inline = re.search(r'<script id="rapid-data" type="application/json">(.*?)</script>', raw, re.S)
                self.assertEqual(json.loads(inline[1]), data)
                other = (ROOT / "supplement" / (name + ".html")).read_text(encoding="utf-8")
                self.assertIn('data-rapid-area="original"', raw)
                self.assertIn('data-rapid-area="supplement"', other)
                self.assertIn(inline[0], other)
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
                        self.assertTrue(q.get("a"))
                        if q["proof"] in ("dispute", "ref"):
                            self.assertTrue(q["basis"] and q["origin"])
                            if not paper.get("extra"):
                                self.assertTrue(q["note"])
                        if q.get("peer"):
                            self.assertEqual(name, "psych")
                            self.assertIn('id="' + q["peer"] + '"',
                                          (ROOT / "psych/practice.html").read_text(encoding="utf-8"))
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
        self.page.clock.set_fixed_time(datetime.fromisoformat("2026-12-20T12:00:00+08:00"))
        self.errors = []
        self.page.on("pageerror", lambda err: self.errors.append(str(err)))
        self.addCleanup(self.page.close)

    def tearDown(self):
        self.assertFalse(self.errors)

    def visit(self, course, suffix="", extra=False):
        p = self.page
        path = "supplement/" + course + ".html" if extra else course + "/rapid.html"
        p.goto(self.base + path + suffix)
        p.wait_for_selector("#question")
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
        self.assertEqual(p.inner_text("#position"), "1 / 4")
        stem = p.inner_text("#stem")
        for letter in "ACDE":
            p.keyboard.press(letter)
        p.tap("#check")
        self.assertIn("C 多选了", p.inner_text("#verdict"))
        p.tap("#source summary")
        p.locator("#twins button", has_text="换一版").tap()
        self.assertEqual(p.inner_text("#position"), "2 / 4")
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
        self.assertIn("自核", p.inner_text("#verdict"))
        self.assertTrue(p.inner_text("#answer").startswith("C"))
        self.assertEqual(p.locator(".is-correct").count(), 0)
        self.assertIn("B（组氨酸）", p.inner_text("#explanation"))
        self.assertIn("/supplement/premed.html", p.url)
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        self.visit("premed")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")

    def test_removed_grade_and_merged_source_resume(self):
        p = self.page
        p.goto(self.base + "learn/index.html")
        p.evaluate("""() => localStorage.setItem('study-desk:rapid:premed:1', JSON.stringify({
            track:'paper/ppt6', cursors:{'paper/ppt6':'ppt6:P59'},
            records:{'ppt6:P59':'wrong'}, wrong:['ppt6:P59'], marked:['ppt6:P59']
        }))""")
        self.visit("premed")
        self.assertNotIn("P59", p.inner_text("#number"))
        self.assertEqual(p.inner_text("#marked"), "已标记 0")
        self.visit("premed", extra=True)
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
        self.assertIn("自核", p.inner_text("#proof"))
        p.tap('[data-letter=B]')
        self.assertIn("教材推定", p.inner_text("#verdict"))
        self.assertIn("医院", p.inner_text("#answer"))
        self.assertIn("医疗服务体系", p.inner_text("#explanation"))
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        self.visit("premed", "?paper=ppt6&n=P57")
        p.tap("#reveal")
        self.assertIn("课件原标 D", p.inner_text("#explanation"))
        self.assertEqual(p.locator(".is-correct").count(), 0)
        self.visit("psych", "?paper=cases")
        p.fill("#draft", "my scratchpad")
        p.tap("#answers-open")
        p.tap("#close")
        self.assertEqual(p.input_value("#draft"), "my scratchpad")
        p.tap("#reveal")
        p.tap("#next")
        self.assertEqual(p.input_value("#draft"), "")
        p.tap("#prev")
        self.assertEqual(p.input_value("#draft"), "my scratchpad")
        self.assertNotIn("my scratchpad", p.evaluate("JSON.stringify(localStorage)"))

    def test_key_table_references_and_no_credit(self):
        p = self.page
        for course, extra, total, review in [
            ("xigai", False, 351, 7), ("psych", False, 232, 24), ("premed", False, 262, 4),
            ("xigai", True, 3, 0), ("psych", True, 347, 8), ("premed", True, 125, 29),
        ]:
            with self.subTest(course=course, extra=extra):
                self.visit(course, "?answers=all", extra)
                self.assertTrue(p.is_visible("#answer-list"))
                self.assertEqual(p.locator(".answer-row").count(), total)
                self.assertNotIn("缺少答案", p.inner_text("#answer-list"))
                self.assertTrue(p.eval_on_selector("#picker", "el=>el.scrollWidth <= el.clientWidth + 1"))
                if review:
                    p.select_option("#answer-filter", "review")
                    self.assertEqual(p.locator(".answer-row").count(), review)
                    row = p.locator(".answer-row").filter(has=p.locator(".answer-options")).first
                    row.locator("summary").tap()
                    self.assertTrue(row.locator(".answer-options").is_visible())
                else:
                    self.assertEqual(p.locator("option[value=review]").count(), 0)
                p.tap("#close")
                self.assertEqual(p.inner_text("#record"), "")
                self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
                self.assertFalse(p.is_visible("#feedback"))
                p.tap("#answers-open")
                self.assertTrue(p.is_visible("#answer-list"))
                p.tap("#close")
        self.visit("psych", "?answers=review")
        row = p.locator(".answer-row").filter(has_text="3岁幼儿大脑")
        self.assertIn("3/4", row.inner_text())
        row.locator(".answer-jump").tap()
        self.assertIn("3岁幼儿", p.inner_text("#stem"))
        p.tap("#reveal")
        self.assertTrue(p.inner_text("#answer").startswith("D"))
        self.assertIn("第 55 页", p.inner_text("#explanation"))
        self.assertEqual(p.locator(".is-correct").count(), 0)
        self.visit("premed", "?paper=w2&n=36")
        p.tap("#reveal")
        self.assertEqual("".join(line[0] for line in p.inner_text("#answer").splitlines()), "ACD")
        self.assertEqual(p.locator(".is-correct").count(), 0)

    def test_original_reference_filter_and_slide_disputes(self):
        p = self.page
        for course, original, disputed in [("premed", 4, 2), ("psych", 24, 6), ("xigai", 7, 0)]:
            with self.subTest(course=course):
                self.visit(course, "?answers=original")
                self.assertEqual(p.locator(".answer-row").count(), original)
                self.assertEqual(p.locator(".answer-row .answer-jump[aria-label*='课件']").count(), 0)
                if course == "psych":
                    memory = p.locator(".answer-row").filter(has_text="短时记忆的保持时间")
                    self.assertIn("5 秒～1 分钟", memory.text_content())
                    self.assertIn("5 秒～2 分钟", memory.text_content())
                self.assertEqual(p.locator('#answer-filter option[value="dispute"]').count(), 0)
                if disputed:
                    self.visit(course, "?answers=dispute")
                    self.assertIn("/supplement/", p.url)
                    self.assertEqual(p.input_value("#answer-filter"), "dispute")
                    self.assertEqual(p.locator(".answer-row").count(), disputed)
                    self.assertTrue(all(t.startswith("P") for t in p.locator(".answer-jump").all_inner_texts()))
                p.tap("#close")
                self.assertEqual(p.inner_text("#record"), "")

    def test_disputed_peers_open_the_same_material_without_grading(self):
        p = self.page
        for paper in BANKS["psych"]["papers"]:
            for q in paper["items"]:
                if not q.get("peer") or q["proof"] != "dispute":
                    continue
                with self.subTest(peer=q["peer"]):
                    query = "?paper=" + paper["id"] + "&n=" + q["n"]
                    self.visit("psych", query)
                    p.tap("#reveal")
                    self.assertIn("近题" if q.get("near") else "原题", p.inner_text("#peer"))
                    p.tap("#peer")
                    p.wait_for_url("**/practice.html#" + q["peer"])
                    source = p.locator("#" + q["peer"])
                    self.assertEqual(p.inner_text("#flow-stage .flow-stem"), source.locator("h3").inner_text())
                    p.locator("#flow-stage .flow-opt").nth(ord(q["a"]) - 65).tap()
                    self.assertEqual(p.locator("#flow-stage .is-miss, #flow-stage .is-correct").count(), 0)
                    self.assertIn(q["note"], p.inner_text("#flow-stage .is-note"))
                    self.assertIn("自评", p.inner_text("#flow-stage .flow-explain-title"))
                    p.tap("#flow-stage .is-note details summary")
                    self.assertIn("来源答案", p.inner_text("#flow-stage .is-note details"))
                    self.assertEqual(p.get_attribute("#flow-stage .is-note a", "href"), "../supplement/psych.html" + query)
                    p.tap("#flow-stage .is-note a")
                    self.assertEqual(p.inner_text("#stem"), q["q"])

    def test_find_and_move_between_sets(self):
        p = self.page
        self.visit("psych")
        p.tap("#about summary")
        p.tap("#path-actions a")
        self.assertEqual(p.inner_text("#position"), "1 / 4")
        p.tap('.desk-segment a[href*="rapid.html"]')
        p.wait_for_url("**/psych/rapid.html")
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
        for name, count in [("single", 72), ("multi", 10), ("fill", 15)]:
            p.tap(f'[data-track="{name}"]')
            self.assertEqual(p.inner_text("#position"), f"1 / {count}")
            self.assertEqual(p.get_attribute(f'[data-track="{name}"]', "aria-current"), "page")
            p.tap("#pick")
            p.tap("[data-view=sheet]")
            p.locator(".sheet button").last.tap()
            self.assertEqual(p.inner_text("#position"), f"{count} / {count}")
            if name != "fill":
                self.assertIn("期中" if name == "single" else "作业", p.inner_text("#number"))
        p.fill("#draft", "仅在当前页")
        p.tap("#star")
        p.tap("#marked")
        self.assertEqual(p.input_value("#draft"), "仅在当前页")
        p.tap("#back")
        p.tap('[data-track=fill]')
        self.assertEqual(p.input_value("#draft"), "仅在当前页")
        p.tap("#about summary")
        p.tap('#links a[href$="#fill"]')
        p.wait_for_url("**/xigai/quiz.html#fill")
        self.visit("xigai", "?set=judge")
        self.assertEqual(p.inner_text("#position"), "1 / 20")
        self.visit("psych", "?set=class")
        self.assertEqual(p.inner_text("#position"), "1 / 25")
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
        p.locator("#finish-actions button", has_text="接着练名词").tap()
        self.assertIn("名词", p.inner_text("#round"))
        self.assertNotIn("基本资料调查表", p.inner_text("#stem"))

    def test_three_routes_and_explicit_endings(self):
        p = self.page
        for course, main, chapters, extra in [
            ("xigai", 117, 189, 3), ("psych", 51, 174, 316), ("premed", 231, 0, 105)
        ]:
            for route, size in [("plan", main), ("chapters", chapters), ("supplement", extra)]:
                if not size:
                    continue
                with self.subTest(course=course, route=route):
                    self.visit(course, "?set=chapters" if route == "chapters" else "", route == "supplement")
                    if route == "plan":
                        self.assertEqual(p.inner_text("#position"), "1 / 10")
                    self.assertFalse(p.is_visible("#inventory"))
                    p.tap("#pick")
                    p.tap("[data-view=sheet]")
                    self.assertEqual(p.locator(".sheet button").count(), size)
                    self.assertEqual(p.locator(".sheet button[data-state]").count(), 0)
                    p.locator(".sheet button").last.tap()
                    self.assertEqual(p.inner_text("#next"), "看小结")
                    p.tap("#next")
                    self.assertTrue(p.is_visible("#finish"))
                    self.assertIn("尚未核对 " + str(size) + " 题", p.inner_text("#finish-detail"))
                    self.assertTrue(p.is_hidden("#question"))
                    self.assertIn("supplement/" if route == "supplement" else course + "/rapid", p.url)
                    if route == "plan":
                        self.assertEqual(p.locator("#finish-actions button", has_text="接着练章测").count(),
                                         int(bool(chapters)))

    def test_resume_with_shuffled_midterm_and_optional_modes(self):
        p = self.page
        self.visit("premed")
        p.tap("#pick")
        p.tap("[data-view=sheet]")
        p.locator('.sheet button[title$=" · 6"][title*="期中"]').first.tap()
        self.assertIn("第 6 题", p.inner_text("#number"))
        stem = p.inner_text("#stem")
        p.reload()
        self.assertEqual(stem, p.inner_text("#stem"))
        p.tap("#star")
        p.tap("[data-letter=A]")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")
        self.visit("premed", extra=True)
        self.assertEqual(p.inner_text("#marked"), "已标记 0")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        p.tap("#next")
        p.tap("#star")
        slide = p.inner_text("#number")
        p.tap('.desk-segment a[href*="rapid.html"]')
        p.wait_for_url("**/premed/rapid.html")
        self.assertEqual(stem, p.inner_text("#stem"))
        self.assertEqual(p.inner_text("#marked"), "已标记 1")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")
        self.visit("premed", extra=True)
        self.assertEqual(p.inner_text("#number"), slide)
        self.assertEqual(p.get_attribute("#star", "aria-pressed"), "true")
        self.visit("psych")
        p.tap("#next")
        main = p.inner_text("#stem")
        p.tap("#about summary")
        p.tap("#path-actions [data-switch]")
        p.tap("#next")
        chapter = p.inner_text("#stem")
        p.tap("#star")
        p.tap(".desk-back")
        p.wait_for_url("**/learn/index.html")
        self.assertEqual(p.get_attribute("#resume-link", "href"), "../psych/rapid.html?set=chapters")
        p.tap("#resume-link")
        p.wait_for_url("**/psych/rapid.html?set=chapters")
        self.assertEqual(chapter, p.inner_text("#stem"))
        p.tap("#back")
        self.assertEqual(main, p.inner_text("#stem"))
        self.assertEqual(p.inner_text("#marked"), "已标记 0")

    def test_supplement_entry_search_and_legacy_links(self):
        p = self.page
        p.goto(self.base + "learn/index.html")
        for term in ("补充练习", "補充練習"):
            p.fill("#search", term)
            self.assertTrue(p.is_visible("#supplement-project"))
            self.assertFalse(p.is_visible("#empty"))
        p.fill("#search", "no-such-source")
        self.assertTrue(p.is_hidden("#supplement-project"))
        p.fill("#search", "补充练习")
        p.focus("#supplement-project")
        p.keyboard.press("Enter")
        p.wait_for_url("**/supplement/index.html")
        self.assertEqual(p.locator(".start").count(), 3)
        p.tap("#psych .start")
        p.wait_for_url("**/supplement/psych.html")
        self.assertEqual(p.inner_text("#position"), "1 / 4")
        self.assertTrue(p.inner_text("#stem").startswith("基本资料调查表"))
        p.tap("#pick")
        p.tap("[data-view=papers]")
        self.assertNotIn("期中卷", p.inner_text("#menu"))
        self.assertIn("课件", p.inner_text("#menu"))
        self.visit("premed", "?paper=ppt6&n=P59&set=chapters")
        self.assertIn("P59", p.inner_text("#number"))
        self.assertIn("/supplement/", p.url)
        self.visit("premed", "?paper=w1&n=23&answers=ppt4", extra=True)
        self.assertNotIn("/supplement/", p.url)
        self.assertIn("第 23 题", p.text_content("#number"))

    def test_short_route_and_optional_cross_project_variants(self):
        p = self.page
        p.goto(self.base + "learn/index.html#short-route")
        p.wait_for_selector("#short-route")
        self.assertEqual(p.locator("#short-route a").count(), 5)
        self.assertTrue(p.is_visible('#short-route a[href="../premed/index.html#video"]'))
        p.tap('#short-route a[href$="premed/rapid.html?set=focus"]')
        p.wait_for_url("**/premed/rapid.html?set=focus")
        self.assertEqual(p.inner_text("#position"), "1 / 10")
        p.tap("#pick")
        catalog = p.locator(".group-index", has_text="原卷与补充练习")
        self.assertFalse(catalog.locator("a").first.is_visible())
        catalog.locator("summary").tap()
        self.assertEqual(catalog.locator("a").count(), 9)
        catalog.locator("button").first.tap()
        self.assertIn("第 13 题", p.inner_text("#number"))
        question = p.inner_text("#stem")
        p.tap("#source summary")
        p.locator("#twins a", has_text="换一版").tap()
        p.wait_for_url("**/supplement/premed.html?paper=ppt6*")
        self.assertIn("P59", p.inner_text("#number"))
        self.assertEqual(p.inner_text("#stem"), question)
        p.tap("#source summary")
        p.locator("#twins a", has_text="换一版").tap()
        p.wait_for_url("**/premed/rapid.html?paper=w3*")
        self.assertIn("第 13 题", p.inner_text("#number"))

    def test_video_priority_resume_and_isolated_marks(self):
        p = self.page
        p.clock.set_fixed_time(datetime.fromisoformat("2026-12-27T19:00:00+08:00"))
        self.visit("premed", extra=True)
        p.tap(".desk-back")
        p.wait_for_url("**/learn/index.html")
        self.assertIn("supplement/premed",p.get_attribute("#resume-link","href"))
        self.assertLess(p.locator("#video").bounding_box()["y"], p.locator("#resume-card").bounding_box()["y"])
        self.assertLess(p.locator("#v-options button").last.bounding_box()["y"]+44,844)
        self.assertEqual(p.locator("#v-options .is-correct").count(),0)
        p.tap("#v-options button:first-child")
        self.assertIn("已放入稍后练",p.inner_text("#v-status"))
        self.assertIn("定期对工人进行体检",p.inner_text("#v-answer"))
        p.tap("#v-next")
        p.fill("#v-insured","56000")
        p.goto(self.base+"premed/index.html#video")
        self.assertEqual(p.input_value("#v-insured"),"56000")
        p.tap("#v-review")
        self.assertFalse(p.is_visible("#v-answer"))
        p.tap("#v-options button:last-child")
        self.assertEqual(p.inner_text("#v-status"),"选对了。")
        self.assertFalse(p.is_visible("#v-review"))
        p.tap('#v-answer a[href*="rapid.html"]')
        p.wait_for_selector("#question")
        self.assertEqual(p.inner_text("#stem"),"在职业病的危害防治和职业人群健康监护中，不属于第一级预防的措施是")
        self.assertFalse(p.is_visible("#answer"))
        self.assertEqual(p.inner_text("#wrong"),"错题回练 0")
        self.assertEqual(p.inner_text("#marked"),"已标记 0")
        p.tap('a[href="./index.html#video"]')
        p.wait_for_selector("#v-prompt")
        self.assertEqual(p.input_value("#v-jump"),"work-check")

    def test_video_bill_counterexamples_and_deep_link(self):
        p = self.page
        p.goto(self.base+"premed/index.html?video=bill#video")
        self.assertEqual(p.input_value("#v-jump"),"bill")
        self.assertNotIn("video=bill",p.url)
        for first, second, hint in [
                ("", "", "请填医保报销"), ("5,60,00", "44000", "请填医保报销"),
                ("56e3", "44000", "请填医保报销"), ("56000.00001", "44000", "先看报销"),
                ("68600", "31400","先看报销"), ("５６，０００元","24000", "自付用总费用")]:
            p.fill("#v-insured", first)
            p.fill("#v-paid", second)
            p.tap("#v-bill button")
            self.assertIn(hint,p.inner_text("#v-status"))
            self.assertFalse(p.is_visible("#v-answer"))
            if "请填" in hint:
                self.assertFalse(p.is_visible("#v-review"))
        p.fill("#v-insured","5.6万元")
        p.fill("#v-paid","44,000")
        p.tap("#v-bill button")
        self.assertIn("都对",p.inner_text("#v-status"))
        self.assertFalse(p.is_visible("#v-review"))
        self.assertEqual(p.locator("#v-answer ol li").count(),4)
        p.fill("#v-insured","5.5万")
        self.assertFalse(p.is_visible("#v-answer"))
        self.assertTrue(p.is_visible("#v-bill button"))
        p.tap("#v-show")
        self.assertIn("44000",p.inner_text("#v-answer"))
        self.assertNotIn("都对",p.inner_text("#v-status"))
        p.tap("#v-next")
        p.reload()
        self.assertEqual(p.input_value("#v-jump"),"pairing")

    def test_video_table_storage_and_sequential_navigation(self):
        p = self.page
        p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})")
        p.goto(self.base+"premed/index.html?video=food-table#video")
        self.assertTrue(p.is_visible("#v-storage"))
        self.assertEqual(p.locator("#v-rows details").count(),4)
        self.assertEqual(p.locator("#v-rows details[open]").count(),0)
        p.tap("#v-rows summary")
        self.assertEqual(p.locator("#v-rows details[open]").count(),1)
        p.tap("#v-show")
        self.assertIn("5～71 h",p.inner_text("#v-rows"))
        self.assertEqual(p.locator("#v-rows details[open]").count(),4)
        p.tap("#v-next")
        self.assertEqual(p.input_value("#v-jump"),"pollution-kind")
        p.select_option("#v-jump","target")
        p.tap("#v-show")
        self.assertIn("个体和确定的群体",p.inner_text("#v-answer"))
        self.assertFalse(p.inner_text("#v-status"))
        p.select_option("#v-jump","vitamins")
        p.tap("#v-show")
        self.assertEqual(p.locator("#v-rows details[open]").count(),6)
        self.assertIn("末尾",p.inner_text("#v-end"))
        p.tap("#v-next")
        self.assertEqual(p.input_value("#v-jump"),"work-check")

    def test_video_singles_all_choices_and_switch_back(self):
        p = self.page
        p.goto(self.base + "premed/index.html?video=bill#video")
        p.fill("#v-insured","5.6万")
        p.tap("#v-mark")
        p.check("#v-only")
        self.assertFalse(p.is_visible("#v-review"))
        self.assertEqual(p.input_value("#v-jump"),"work-check")
        self.assertEqual(p.locator("#v-jump optgroup").first.locator("option").count(),5)
        p.tap("#v-next")
        self.assertEqual(p.input_value("#v-jump"),"pairing")
        p.reload()
        self.assertTrue(p.is_checked("#v-only"))
        self.assertEqual(p.input_value("#v-jump"),"pairing")
        p.uncheck("#v-only")
        self.assertEqual(p.input_value("#v-jump"),"bill")
        self.assertEqual(p.input_value("#v-insured"),"5.6万")
        self.assertTrue(p.is_visible("#v-review"))
        p.goto(self.base + "premed/index.html?mode=single#video")
        self.assertEqual(p.input_value("#v-jump"),"pairing")
        self.assertTrue(p.is_checked("#v-only"))
        result = p.evaluate("""() => {
          const $ = id => document.getElementById('v-'+id);
          const all = JSON.parse(document.getElementById('video-data').textContent).flatMap(g=>g.items);
          const ids = [...$('jump').options].map(opt=>opt.value), failed = [];
          let choices = 0;
          for (const id of ids) {
            const q = all.find(item=>item.id===id);
            $('jump').value = id;
            $('jump').dispatchEvent(new Event('change'));
            if (!q.options || q.options.length!==$('options').children.length) throw Error(id);
            for (const [i,opt] of q.options.entries()) {
              const btn = $('options').children[i];
              if (!$('answer').hidden || btn.lastChild.textContent!==opt) failed.push(id);
              btn.click();
              const yes = q.key==='ABCDE'[i];
              if ($('answer').hidden || !$('answer').innerText.includes(q.answer) ||
                  yes!==btn.classList.contains('is-correct') || yes===btn.classList.contains('is-miss') ||
                  yes!==$('status').textContent.startsWith('选对了') ||
                  document.documentElement.scrollWidth>innerWidth) failed.push(id);
              $('retry').click();
              choices++;
            }
            $('next').click();
            if ($('jump').value!==ids[(ids.indexOf(id)+1)%ids.length]) failed.push(id);
          }
          return [ids.length,choices,failed];
        }""")
        self.assertEqual(result,[52,259,[]])
        p.select_option("#v-jump",index=51)
        p.tap("#v-show")
        self.assertIn("视频单选末尾",p.inner_text("#v-end"))
        p.goto(self.base + "premed/index.html#infant-check")
        p.wait_for_selector("#infant-check + div")
        self.assertIn("1个月",p.inner_text("#infant-check + div"))
        self.assertIn("7 个月",p.inner_text("#infant-check + div"))
        self.assertEqual(p.locator("#infant-check + div button").count(),0)

    def test_video_guide_returns_to_the_matching_question(self):
        p = self.page
        p.goto(self.base + "premed/index.html#topic-iron")
        all_q = [q for group in json.loads(p.text_content("#video-data")) for q in group["items"]]
        links = p.locator("a[data-video-ref]").evaluate_all("""nodes => nodes.map(a => [
            a.closest('.desk-fold').querySelector('summary').id, a.dataset.videoRef,
            a.getAttribute('href')])""")
        self.assertCountEqual(links, [["topic-"+q["topic"],q["id"],"./index.html?video="+q["id"]+"#video"]
                                     for q in all_q])
        p.tap("#topic-iron + div details summary")
        p.tap('a[data-video-ref="iron-absorb"]')
        p.wait_for_selector("#v-options button")
        self.assertEqual(p.input_value("#v-jump"),"iron-absorb")
        self.assertTrue(p.is_hidden("#v-answer"))
        p.tap("#v-show")
        p.tap('#v-answer a[href="#topic-iron"]')
        p.wait_for_selector("#topic-iron + div")
        self.assertTrue(p.is_visible("#topic-iron"))
        self.assertEqual(p.input_value("#v-jump"),"iron-absorb")

    def test_premed_focus_all_rounds_and_reveal(self):
        p = self.page
        self.visit("premed", "?set=focus")
        groups = json.loads((ROOT / "design/rapid/premed-focus.json").read_text(encoding="utf-8"))["rounds"]
        actual = p.evaluate("""() => {
          const original = JSON.parse(document.querySelector('#rapid-data').textContent).papers;
          const qs = new Map(original.flatMap(p => p.items.map(q => [p.id+':'+q.n, q])));
          const $ = sel => document.querySelector(sel);
          const ids = [];
          for (const group of JSON.parse($('#teacher-focus').textContent).rounds) {
            for (const [index,id] of group.items.entries()) {
              const q = qs.get(id);
              if ($('#stem').textContent !== q.q || $('#position').textContent !== (index+1)+' / '+group.items.length ||
                  !$('#feedback').hidden || $('#explanation').textContent || $('#answer').textContent) throw Error(id);
              const choices = [...document.querySelectorAll('#choices button')];
              if (choices.length !== q.o.length || choices.some((el,i) => el.lastChild.textContent !== q.o[i])) throw Error(id);
              for (const letter of q.a) $('#choices [data-letter="'+letter+'"]').click();
              if (q.type === '多选') $('#check').click();
              if ($('#verdict').textContent !== '答对了' || !$('#explanation a')?.hash.startsWith('#topic-') ||
                  $('#explanation a').hash !== $('#twins a').hash) throw Error(id);
              if (id === 'w1:22' && (!$('#answer').textContent.includes('社会动员') ||
                  !$('#explanation').textContent.includes('强化社区行动'))) throw Error('mixed strategies');
              ids.push(id);
              $('#next').click();
            }
          }
          return ids;
        }""")
        self.assertEqual(actual, [i for g in groups for i in g["items"]])
        self.assertIn("独立答对 71 题", p.inner_text("#finish-detail"))
        self.assertEqual(p.get_attribute("#finish-actions a", "href"), "./index.html#teacher")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")

    def test_premed_focus_resume_and_shared_families(self):
        p = self.page
        self.visit("premed")
        p.tap("#next")
        prior = p.inner_text("#number")
        self.visit("premed", "?paper=w1&n=7")
        p.tap("#star")
        self.visit("premed", "?set=focus")
        self.assertEqual(p.inner_text("#marked"), "已标记 0")
        self.assertIn("第 13 题", p.inner_text("#number"))
        p.tap("[data-letter=A]")
        self.assertFalse(p.is_visible("#answer"))
        self.assertFalse(p.is_visible("#explanation"))
        self.assertEqual(p.inner_text("#wrong"), "错题回练 1")
        p.tap("#star")
        p.tap("#next")
        second = p.inner_text("#stem")
        p.reload()
        self.assertEqual(p.inner_text("#stem"), second)
        p.tap("#wrong")
        p.tap("[data-letter=E]")
        self.assertEqual(p.inner_text("#wrong"), "错题回练 0")
        p.tap("#back")
        self.assertEqual(p.inner_text("#stem"), second)
        p.tap("#back")
        self.assertEqual(p.inner_text("#number"), prior)
        self.assertEqual(p.inner_text("#marked"), "已标记 2")
        p.tap("#about summary")
        p.tap("#lectures-switch")
        self.assertEqual(p.inner_text("#stem"), second)
        self.visit("premed", "?paper=w3&n=24")
        self.assertEqual(p.inner_text("#record"), "独立答对")
        self.assertEqual(p.get_attribute("#star", "aria-pressed"), "true")
        self.visit("premed", "?set=focus&at=ppt6:P57")
        self.assertEqual(p.inner_text("#stem"), second)
        self.visit("premed", "?set=focus&at=w1:22")
        p.tap("#reveal")
        p.tap("#explanation a")
        p.wait_for_url("**/premed/index.html#topic-strategy")
        p.wait_for_selector("#topic-strategy + div")
        p.tap('[data-original="w1:22"]')
        p.wait_for_url("**/premed/rapid.html?set=focus")
        self.assertIn("第 22 题", p.inner_text("#number"))
        self.assertFalse(p.is_visible("#answer"))
        self.visit("premed", extra=True)
        self.assertEqual(p.inner_text("#marked"), "已标记 0")

    def test_premed_focus_deep_links_and_invalid_index(self):
        p = self.page
        p.goto(self.base + "premed/index.html#topic-bill")
        self.assertTrue(p.is_visible("#topic-bill + div"))
        self.assertFalse(p.is_visible("#topic-bill + div ol"))
        p.tap("#topic-bill + div details summary")
        self.assertIn("56000", p.inner_text("#topic-bill + div ol"))
        self.assertIn("44000", p.inner_text("#topic-bill + div ol"))
        p.goto(self.base + "premed/index.html#topic-food-table")
        self.assertEqual(p.locator("#topic-food-table + div tbody tr:visible").count(), 4)
        self.assertTrue(p.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        source = (ROOT / "premed/rapid.html").read_text(encoding="utf-8")
        prefix, payload = source.split('<script id="teacher-focus"')
        bad = prefix + '<script id="teacher-focus"' + payload.replace('"w4:13"', '"ppt6:P57"', 1)
        p.route("**/bad-focus.html*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=bad))
        p.goto(self.base + "bad-focus.html?set=focus")
        self.assertIn("重点索引不完整", p.inner_text("body"))
        self.assertTrue(p.is_visible("#question"))
        self.assertFalse(p.is_visible("#error"))
        self.assertFalse(p.url.endswith("?set=focus"))
        self.assertEqual(p.inner_text("#coverage"), "先练重复题")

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
