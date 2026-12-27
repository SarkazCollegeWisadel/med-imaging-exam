"""Check lecture prompts against the source map, then embed the same desk on both pages."""

import json
import re
from pathlib import Path
from urllib.parse import urlencode

from .teacher_focus import checked_focus


HERE = Path(__file__).parent
KINDS = {"slide": "投影片原题", "flash": "翻页原题", "figure": "插图提问", "table": "遮表回忆",
         "oral": "口述整理", "cue": "口述考法"}


def checked_time(at, clips):
    stamp = re.fullmatch(r"(9\.[123]) (\d\d):([0-5]\d(?:\.\d{1,3})?)", at)
    if not stamp or int(stamp[2])*60 + float(stamp[3]) >= clips[stamp[1]]["seconds"]:
        raise ValueError(f"invalid lecture time {at}")
    return stamp[1]


def checked_video(bank):
    data = checked_focus(bank)
    cards = {c["id"]: c for ch in data["chapters"] for c in ch["cards"]}
    selected = {ref for group in data["rounds"] for ref in group["items"]}
    slides = {p["id"] + ":" + q["n"]: q for p in bank["papers"]
              if p["id"] in {"ppt4", "ppt6"} and p.get("extra") for q in p["items"]}
    originals = {p["id"] + ":" + q["n"]: q for p in bank["papers"]
                 if not p.get("extra") and re.fullmatch(r"w[1-5]", p["id"]) for q in p["items"]}
    groups = json.loads((HERE / "premed-video.json").read_text(encoding="utf-8"))
    seen, moments, multiple = set(), set(), set()
    for group in groups:
        if not group["title"] or not 1 <= len(group["items"]) <= 10:
            raise ValueError("premed: invalid lecture group")
        for q in group["items"]:
            key = q["id"]
            if key in seen or not re.fullmatch("[a-z-]+", key) or not q["title"]:
                raise ValueError(f"{key}: invalid video question")
            seen.add(key)
            clip = checked_time(q["at"], data["clips"])
            for at in [q["at"], *q.get("also", [])]:
                if checked_time(at, data["clips"]) != clip or at in moments:
                    raise ValueError(f"{key}: duplicate or invalid timestamp {at}")
                moments.add(at)
            card = cards[q.setdefault("topic", key)]
            if not card["at"].startswith(clip):
                raise ValueError(f"{key}: wrong clip for topic")
            q["label"] = KINDS[q["kind"]]
            if "ppt" in q:
                # Only an individually witnessed video frame can cite a page. Never
                # enqueue a whole supplementary paper or copy its practice history.
                slide = slides[q["ppt"]]
                paper, page = q["ppt"].split(":P")
                if clip != {"ppt4": "9.2", "ppt6": "9.3"}[paper] or q["kind"] != "flash":
                    raise ValueError(f"{key}: wrong lecture for {paper}")
                q["source"] = f'另见第{("四" if paper == "ppt4" else "六")}章课件第 {page} 页'
                q.setdefault("prompt", slide["q"])
                if slide.get("o"):
                    if slide["proof"] != "slide" or q.get("key") != slide["a"]:
                        raise ValueError(f"{key}: disputed slide or wrong key")
                    q["options"] = slide["o"]
                elif q["prompt"] != slide["q"] or not slide["a"].startswith(q["answer"]):
                    raise ValueError(f"{key}: compare the short answer to the course page")
            if q.get("also"):
                q["source"] = (q.get("source", "") + " · " if q.get("source") else "") + "另见 " + "、".join(q["also"])
            ref = q.get("ref") or q.get("match")
            if ref:
                original = originals[ref]
                if not original.get("o") or not original.get("a") or original["proof"] not in {"key", "mark"}:
                    raise ValueError(f"{key}: missing original key {ref}")
                paper, number = ref.split(":")
                query = {"set": "focus", "at": ref} if ref in selected else {"paper": paper, "n": number}
                q["query"] = urlencode(query)
            if "match" in q:
                # The displayed order is the slide's, NOT the shuffled order in the homework.
                options, letter = q["options"], q["key"]
                if (ref not in card["items"] or q["match"] != ref
                        or len(set(options)) != len(options) or sorted(options) != sorted(original["o"])
                        or not re.fullmatch("[A-E]", letter) or len(original["a"]) != 1
                        or options[ord(letter)-65] != original["o"][ord(original["a"])-65]):
                    raise ValueError(f"{key}: slide and marked answer disagree")
                q["prompt"] = original["q"]
            if "options" in q or "key" in q:
                opts = q["options"]
                signature = (q["prompt"], *sorted(opts))
                if (q["kind"] not in {"slide", "flash"} or not 4 <= len(opts) <= 5
                        or len(set(opts)) != len(opts) or not all(opts) or not q["why"]
                        or not re.fullmatch("[A-E]",q["key"]) or ord(q["key"])-65 >= len(opts)
                        or signature in multiple):
                    raise ValueError(f"{key}: missing or duplicate question, alternatives or key")
                multiple.add(signature)
                q["answer"] = q["key"] + " · " + opts[ord(q["key"])-65]
            elif "amounts" in q:
                amounts = q["amounts"]
                shown = [int(re.search(r"= (\d+) 元", step)[1]) for step in card["steps"][-2:]]
                if (shown != amounts or len(amounts) != 2 or sum(amounts) != 100000
                        or amounts[0] != min(100000-2000, 80000)*70//100):
                    raise ValueError(f"{key}: amounts do not match 25:58")
                q.update(steps=card["steps"], why=card["note"])
            elif q["kind"] == "table" or q.get("answer") == "$table":
                q["table"] = []
                for left, middle, right in card["table"][1:]:
                    name, line = left.split("\n")
                    if key == "food-table":
                        delay, temp = middle.split("\n")
                        pair = [name, f"{line} · {delay} · {temp}\n{right}"]
                    else:
                        vitamin, alias = name.split(" ", 1)
                        pair = [f"{vitamin} · {line}", f"{alias} · {middle}\n{right}"]
                    q["table"].append(pair)
                q.pop("answer", None)
            else:
                for field in ["answer", "why"]:
                    if str(q.get(field, "")).startswith("$"):
                        q[field] = card[q[field][1:]]
                if not q.get("answer"):
                    raise ValueError(f"{key}: missing recall answer")
            if not q["prompt"] or any(not url.startswith("https://") for _, url in q.get("links", [])):
                raise ValueError(f"{key}: missing prompt or invalid reference")
    return groups


def apply_video(source, page, groups):
    """All data and assets inline so that the guide can still be opened offline."""
    hub = page == "learn/index.html"
    payload = json.dumps(groups, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    base = "../premed/" if hub else "./"
    template = (HERE / "video.html").read_text(encoding="utf-8").strip()
    fields = {
        "hidden": " hidden" if hub else "", "base": base, "data": payload,
        "js": (HERE / "video.js").read_text(encoding="utf-8").strip(),
        "guide": base + "index.html" if hub else "",
    }
    body = re.sub(r"{{([a-z]+)}}", lambda m: fields[m[1]], template)
    style = '<style id="lecture-style">\n' + (HERE / "video.css").read_text(encoding="utf-8").strip() + '\n</style>'
    source = re.sub(r'<style id="lecture-style">.*?</style>\n?', '', source, flags=re.S)
    start, end = "<!-- video-practice:start -->", "<!-- video-practice:end -->"
    if source.count(start) != 1 or source.count(end) != 1 or source.index(start) >= source.index(end):
        raise ValueError(f"{page}: check video practice markers")
    source = source.replace("</head>", style + "\n</head>", 1)
    return source[:source.index(start)+len(start)] + "\n" + body + "\n" + source[source.index(end):]
