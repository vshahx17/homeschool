#!/usr/bin/env python3
"""
One-off import (already run; do not re-run, it would drop later edits such as the
standards mapping): rebuild src/content/curriculum/grade-2/*.json around Varun's full
Q1–Q4 curriculum file, keeping the richer hand-written Pearls where topics match.

  python3 -I scripts/import/build_full.py <full_curriculum_seeder.json>

* Base content is read from git (BASE_REF) so the script can be re-run safely.
* His Pearls become `depth: "full"` when enrich_q2.json has an entry for them,
  otherwise `depth: "outline"` (his questions only, to be deepened later).
* Merged Pearls keep the hand-written spark and append his questions (deduped by prompt).
* His science computational-thinking chapters move into Digital Making.
* Slugs are renumbered {subject}-{chapter}-{n}-{tail} and prerequisites remapped.
"""
import json, re, subprocess, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASE_REF = "ffcac8a"
OUT = ROOT / "src/content/curriculum/grade-2"
SUBJECTS = ["math", "ela", "science", "humanities", "digital"]

full = json.load(open(sys.argv[1]))
enrich = json.load(open(ROOT / "scripts/import/enrich_q2.json"))
his_ch = {c["id"]: c for c in full["chapters"]}
his_p = {p["id"]: (p, c) for c in full["chapters"] for p in c["pearls"]}
base = {s: json.loads(subprocess.check_output(["git", "-C", str(ROOT), "show", f"{BASE_REF}:src/content/curriculum/grade-2/{s}.json"])) for s in SUBJECTS}
mine_p = {p["slug"]: p for s in SUBJECTS for c in base[s]["chapters"] for p in c["pearls"]}
mine_c = {c["slug"]: c for s in SUBJECTS for c in base[s]["chapters"]}
mine_o = {o["slug"]: o for s in SUBJECTS for c in base[s]["chapters"] for o in c["osce_stations"]}

QUARTER_DIFFICULTY = {1: 2, 2: 3, 3: 3, 4: 4}
PARENT_TIP = {
    "math": "Ask him to show it with objects or a drawing before he writes numbers. If he can teach it back to you, he owns it.",
    "ela": "Read the examples aloud together and ask him to make up one of his own. Silly sentences are fine; they stick better.",
    "science": "Let him predict before he tests. Write the prediction down so he can compare it with what happened.",
    "humanities": "Connect it to something he knows: a place you've visited, a shop in Foster City, or a book he loves.",
    "digital": "Let him be the computer first (unplugged), then try it on screen.",
}

# ---------------------------------------------------------------------------
# Mapping. Pearls: ("m", mine) | ("h", his) | ("mh", mine, his); add "stretch" to make it non-core.
# OSCEs: ("h", his chapter id) | ("m", mine osce slug); the first is the main station.
# ---------------------------------------------------------------------------
P = lambda *a: a
PLAN = {
    "math": [
        dict(his="math-q1-ch1", mine="math-1-place-value", pearls=[P("mh", "math-1-1-base-ten-bundling", "math-q1-ch1-p1"), P("mh", "math-1-2-comparing-magnitudes", "math-q1-ch1-p2"), P("mh", "math-1-5-alien-counting", "math-q1-ch1-p3"), P("m", "math-1-6-digit-detective", "stretch")], osce=[P("m", "math-1-osce-vault-architect"), P("m", "math-1-osce-star-stone-bank")]),
        dict(his="math-q1-ch2", mine=None, tail="addition-strategies", pearls=[P("mh", "math-1-3-mental-compensation", "math-q1-ch2-p1"), P("mh", "math-1-4-friendly-pairs", "math-q1-ch2-p2"), P("mh", "math-2-2-bar-models", "math-q1-ch2-p3")], osce=[P("m", "math-2-osce-grocery-run")]),
        dict(his="math-q2-ch3", mine=None, tail="subtraction-comparison", pearls=[P("h", "math-q2-ch3-p1"), P("h", "math-q2-ch3-p2"), P("h", "math-q2-ch3-p3")], osce=[P("h", "math-q2-ch3")]),
        dict(his="math-q2-ch4", mine="math-2-visual-algebra", pearls=[P("mh", "math-2-3-parentheses", "math-q2-ch4-p1"), P("mh", "math-2-1-balance-scales", "math-q2-ch4-p2"), P("mh", "math-2-4-working-backwards", "math-q2-ch4-p3")], osce=[P("h", "math-q2-ch4"), P("m", "math-2-osce-mystery-bag-market")]),
        dict(his="math-q3-ch5", mine="math-3-geometry", tail="measurement-geometry", pearls=[P("h", "math-q3-ch5-p1"), P("m", "math-3-1-polygons-angles"), P("mh", "math-3-2-perimeter-puzzles", "math-q3-ch5-p2"), P("mh", "math-3-3-area-tiling", "math-q3-ch5-p3"), P("m", "math-3-4-polyominoes-symmetry", "stretch")], osce=[P("h", "math-q3-ch5"), P("m", "math-3-osce-zoo-enclosure")]),
        dict(his="math-q3-ch6", mine=None, tail="parity-arrays", pearls=[P("h", "math-q3-ch6-p1"), P("h", "math-q3-ch6-p2"), P("mh", "math-4-4-arrays-scaling", "math-q3-ch6-p3")], osce=[P("h", "math-q3-ch6")]),
        dict(his="math-q4-ch7", mine=None, tail="big-numbers-cryptarithms", pearls=[P("h", "math-q4-ch7-p1"), P("h", "math-q4-ch7-p2"), P("h", "math-q4-ch7-p3")], osce=[P("h", "math-q4-ch7")]),
        dict(his="math-q4-ch8", mine="math-4-combinatorics-logic", tail="fractions-money-logic", pearls=[P("h", "math-q4-ch8-p1"), P("h", "math-q4-ch8-p2"), P("mh", "math-4-2-systematic-counting", "math-q4-ch8-p3"), P("m", "math-4-1-venn-diagrams", "stretch"), P("m", "math-4-3-knights-knaves", "stretch")], osce=[P("h", "math-q4-ch8"), P("m", "math-4-osce-party-planner")]),
    ],
    "ela": [
        dict(his="ela-q1-ch1", mine="ela-1-architecture-of-language", pearls=[P("mh", "ela-1-1-parts-of-speech", "ela-q1-ch1-p1"), P("mh", "ela-1-2-action-linking-verbs", "ela-q1-ch1-p2"), P("mh", "ela-1-3-subject-predicate", "ela-q1-ch1-p3"), P("m", "ela-1-4-active-passive", "stretch")], osce=[P("m", "ela-1-osce-sentence-surgeon"), P("m", "ela-1-osce-sentence-factory")]),
        dict(his="ela-q1-ch2", mine="ela-2-active-reading", pearls=[P("mh", "ela-2-1-character-motivation", "ela-q1-ch2-p1"), P("mh", "ela-2-2-prove-it", "ela-q1-ch2-p2"), P("mh", "ela-2-3-swbs-summary", "ela-q1-ch2-p3")], osce=[P("m", "ela-2-osce-book-critic-podcast")]),
        dict(his="ela-q2-ch3", mine="ela-3-etymology", pearls=[P("mh", "ela-3-1-bio-geo", "ela-q2-ch3-p1"), P("m", "ela-3-2-tele-port"), P("mh", "ela-3-3-struct-and-more", "ela-q2-ch3-p2"), P("h", "ela-q2-ch3-p3")], osce=[P("h", "ela-q2-ch3"), P("m", "ela-3-osce-word-museum")]),
        dict(his="ela-q2-ch4", mine=None, tail="sentence-architecture", pearls=[P("h", "ela-q2-ch4-p1"), P("h", "ela-q2-ch4-p2"), P("h", "ela-q2-ch4-p3")], osce=[P("h", "ela-q2-ch4")]),
        dict(his="ela-q3-ch5", mine="ela-4-poetics-reading", tail="poetics", pearls=[P("mh", "ela-4-2-rhythm-alliteration", "ela-q3-ch5-p1"), P("mh", "ela-4-1-metaphor-simile", "ela-q3-ch5-p2"), P("h", "ela-q3-ch5-p3")], osce=[P("h", "ela-q3-ch5"), P("m", "ela-4-osce-poetry-cafe")]),
        dict(his="ela-q3-ch6", mine=None, tail="nonfiction", pearls=[P("h", "ela-q3-ch6-p1"), P("h", "ela-q3-ch6-p2"), P("h", "ela-q3-ch6-p3")], osce=[P("h", "ela-q3-ch6")]),
        dict(his="ela-q4-ch7", mine=None, tail="four-level-analysis", pearls=[P("mh", "ela-1-5-sentence-xray", "ela-q4-ch7-p1"), P("h", "ela-q4-ch7-p2"), P("h", "ela-q4-ch7-p3")], osce=[P("h", "ela-q4-ch7")]),
        dict(his="ela-q4-ch8", mine="ela-5-structured-persuasion", tail="cer-composition", pearls=[P("h", "ela-q4-ch8-p1"), P("mh", "ela-5-1-cer-oral", "ela-q4-ch8-p2"), P("mh", "ela-5-2-cer-paragraph", "ela-q4-ch8-p3")], osce=[P("h", "ela-q4-ch8"), P("m", "ela-5-osce-town-council-pitch")]),
    ],
    "science": [
        dict(his="science-q1-ch1", mine="science-1-matter", pearls=[P("mh", "science-1-1-fair-test", "science-q1-ch1-p1"), P("mh", "science-1-2-states-of-matter", "science-q1-ch1-p2"), P("mh", "science-1-3-density-buoyancy", "science-q1-ch1-p3"), P("m", "science-1-4-mixtures-reactions"), P("m", "science-1-5-oobleck", "stretch")], osce=[P("m", "science-1-osce-foil-boat"), P("m", "science-1-osce-mystery-substance")]),
        dict(his="science-q2-ch3", mine=None, tail="motion-forces", pearls=[P("h", "science-q2-ch3-p1"), P("mh", "science-2-1-gravity-friction", "science-q2-ch3-p2"), P("h", "science-q2-ch3-p3")], osce=[P("h", "science-q2-ch3")]),
        dict(his="science-q2-ch4", mine="science-2-forces-machines", tail="simple-machines", pearls=[P("mh", "science-2-2-simple-machines", "science-q2-ch4-p1"), P("h", "science-q2-ch4-p2"), P("h", "science-q2-ch4-p3"), P("m", "science-2-3-energy", "stretch")], osce=[P("h", "science-q2-ch4")]),
        dict(his="science-q3-ch5", mine="science-3-earth-ecosystems", tail="weather-water", pearls=[P("mh", "science-3-1-water-cycle-weather", "science-q3-ch5-p1"), P("h", "science-q3-ch5-p2"), P("h", "science-q3-ch5-p3"), P("m", "science-3-3-plates-erosion", "stretch")], osce=[P("h", "science-q3-ch5"), P("m", "science-3-osce-weather-reporter")]),
        dict(his="science-q4-ch7", mine=None, tail="ecosystems", pearls=[P("h", "science-q4-ch7-p1"), P("mh", "science-3-2-food-webs", "science-q4-ch7-p2"), P("h", "science-q4-ch7-p3")], osce=[P("h", "science-q4-ch7")]),
        dict(his="science-q4-ch8", mine=None, tail="engineering-design", pearls=[P("h", "science-q4-ch8-p1"), P("h", "science-q4-ch8-p2"), P("h", "science-q4-ch8-p3")], osce=[P("h", "science-q4-ch8"), P("m", "science-2-osce-bridge-inspector")]),
    ],
    "humanities": [
        dict(his="humanities-q1-ch1", mine="humanities-1-cartography", pearls=[P("mh", "humanities-1-1-map-tools", "humanities-q1-ch1-p1"), P("mh", "humanities-1-2-continents-landforms", "humanities-q1-ch1-p2"), P("mh", "humanities-1-3-physical-maps", "humanities-q1-ch1-p3"), P("m", "humanities-1-4-latitude-longitude", "stretch")], osce=[P("m", "humanities-1-osce-island-cartographer")]),
        dict(his="humanities-q1-ch2", mine="humanities-2-river-civilizations", pearls=[P("mh", "humanities-2-1-hunters-farmers", "humanities-q1-ch2-p1"), P("mh", "humanities-2-2-river-valleys", "humanities-q1-ch2-p2"), P("mh", "humanities-2-3-irrigation-specialization", "humanities-q1-ch2-p3")], osce=[P("m", "humanities-2-osce-town-founder")]),
        dict(his="humanities-q2-ch3", mine=None, tail="egypt-mesopotamia", pearls=[P("mh", "humanities-3-1-writing-systems", "humanities-q2-ch3-p1"), P("h", "humanities-q2-ch3-p2"), P("h", "humanities-q2-ch3-p3")], osce=[P("h", "humanities-q2-ch3")]),
        dict(his="humanities-q2-ch4", mine="humanities-3-innovation-trade", tail="trade-currency", pearls=[P("mh", "humanities-3-2-barter-currency", "humanities-q2-ch4-p1"), P("h", "humanities-q2-ch4-p2"), P("mh", "humanities-3-3-wonders-silk-road", "humanities-q2-ch4-p3")], osce=[P("h", "humanities-q2-ch4"), P("m", "humanities-3-osce-silk-road-post")]),
        dict(his="humanities-q3-ch5", mine=None, tail="greece-rome", pearls=[P("h", "humanities-q3-ch5-p1"), P("h", "humanities-q3-ch5-p2"), P("h", "humanities-q3-ch5-p3"), P("m", "humanities-4-3-laws-shared-problems", "stretch")], osce=[P("h", "humanities-q3-ch5")]),
        dict(his="humanities-q3-ch6", mine=None, tail="india-china", pearls=[P("h", "humanities-q3-ch6-p1"), P("h", "humanities-q3-ch6-p2"), P("h", "humanities-q3-ch6-p3")], osce=[P("h", "humanities-q3-ch6")]),
        dict(his="humanities-q4-ch7", mine="humanities-4-economics-civics", tail="economics", pearls=[P("mh", "humanities-4-1-scarcity-opportunity-cost", "humanities-q4-ch7-p1"), P("mh", "humanities-4-2-supply-demand", "humanities-q4-ch7-p2"), P("h", "humanities-q4-ch7-p3")], osce=[P("h", "humanities-q4-ch7"), P("m", "humanities-4-osce-foster-city-cafe")]),
        dict(his="humanities-q4-ch8", mine=None, tail="luminary-expo", pearls=[P("h", "humanities-q4-ch8-p1"), P("h", "humanities-q4-ch8-p2"), P("h", "humanities-q4-ch8-p3")], osce=[P("h", "humanities-q4-ch8")]),
    ],
}
# His computational-thinking Pearls (filed under science) merge into Digital Making.
DIGITAL_MERGE = {
    "digital-1-1-algorithms": ["science-q1-ch2-p1"],
    "digital-1-2-loops-conditionals": ["science-q3-ch6-p1", "science-q3-ch6-p2"],
    "digital-1-3-decomposition-debugging": ["science-q1-ch2-p2", "science-q1-ch2-p3"],
    "digital-3-1-sprites-events": ["science-q3-ch6-p3"],
}
DIGITAL_EXTRA_OSCE = {"digital-3-block-coding": ["science-q3-ch6"]}

BIG_IDEA = {
    "math-q1-ch2": "Numbers can be moved, split and regrouped without changing the total, so pick the friendliest path.",
    "math-q2-ch3": "Subtraction is a distance. You can count up, take away, or compare, and the gap stays the same.",
    "math-q3-ch5": "Measuring means choosing a unit and counting it: around the edge for perimeter, inside for area.",
    "math-q3-ch6": "Even and odd follow rules you can prove, and multiplication is just rows of equal groups.",
    "math-q4-ch7": "The same place-value rules work from ones to millions, which is why stacking algorithms work.",
    "math-q4-ch8": "Fractions are fair shares, money is place value, and a systematic list never misses a case.",
    "ela-q2-ch4": "Every complete sentence has a subject and a predicate; objects, adverbs and phrases add depth.",
    "ela-q3-ch6": "Nonfiction makes claims. Readers find the main idea, check the evidence, and separate fact from opinion.",
    "ela-q4-ch7": "Any sentence can be X-rayed on four levels: words, sentence parts, phrases and clauses.",
    "science-q2-ch3": "Things keep doing what they're doing until an unbalanced force (a push, friction or gravity) changes it.",
    "science-q2-ch4": "Simple machines trade distance for force, so a small push over a long way lifts something heavy.",
    "science-q3-ch5": "The sun powers the water cycle, and air pressure and temperature differences make wind and weather.",
    "science-q4-ch7": "Energy flows from the sun through producers, consumers and decomposers, and every link matters.",
    "science-q4-ch8": "Engineers define the problem, build, test, measure and improve, and failure is data.",
    "humanities-q2-ch3": "Writing and written laws let early cities keep records, share rules and plan around the river.",
    "humanities-q2-ch4": "Money solved barter's problems, and trade routes carried ideas as well as goods.",
    "humanities-q3-ch5": "Greece and Rome tested new ways for citizens to govern and built engineering that still stands.",
    "humanities-q3-ch6": "India and China invented systems (zero, paper, the compass) that changed the whole world.",
    "humanities-q4-ch7": "Every choice has a cost, prices respond to supply and demand, and money can be spent, saved or shared.",
    "humanities-q4-ch8": "Big questions connect every subject. Research, build and explain your own answer to an audience.",
}
FRAMEWORKS = ["Beast Academy", "Singapore Dimensions", "Cambridge", "MCT", "NGSS", "IB PYP", "CSTA", "CA History-Social Science", "CA Economics", "Curiosity Chronicles", "William & Mary", "AoPS"]

def kebab(s, words=4):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"\(.*?\)", "", s).lower().replace("&", " ")
    w = [x for x in re.split(r"[^a-z0-9]+", s) if x and x not in ("the", "a", "an", "of", "and", "vs", "to")]
    return "-".join(w[:words])

def norm(s):
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()

def plain(md):
    return re.sub(r"[*`_#]", "", md)

def standard(ref):
    for f in FRAMEWORKS:
        if ref.startswith(f):
            return {"framework": f, "ref": ref[len(f):].strip() or ref}
    return {"framework": "Cross-curricular", "ref": ref}

def convert_q(q):
    t = q["type"]
    if t == "multiple_choice_av":
        return {"kind": "choice", "prompt": q["prompt"], "choices": q["options"], "answer": q["options"].index(q["correct_answer"]), "hint": q["animated_hint"], "explain": q["animated_hint"]}
    if t == "drag_and_drop":
        return {"kind": "number", "prompt": q["prompt"], "answer": q["target_value"], "hint": q["animated_hint"], "explain": q["animated_hint"]}
    if t == "voice_response":
        return {"kind": "voice", "prompt": q["prompt"], "look_for": [f"Mentions {k}" for k in q["rubric_keywords"]] + [f"Hint if stuck: {q['animated_hint']}"]}
    raise ValueError(t)

KIND_TYPE = {"choice": "multiple_choice", "number": "drag_drop", "order": "drag_drop", "sort": "drag_drop", "balance": "balance_scale", "voice": "voice_response"}

def append_items(items, new):
    seen = {norm(i["prompt"]) for i in items}
    for i in new:
        if norm(i["prompt"]) not in seen:
            items.append(i)
            seen.add(norm(i["prompt"]))

def his_pearl(pid, subject, quarter):
    p, _ = his_p[pid]
    e = enrich.get(pid)
    items = [convert_q(q) for q in p["av_assessment_json"]["questions"]]
    intro = p["av_assessment_json"].get("tts_intro", "")
    out = {
        "slug": kebab(p["title"]),
        "title": re.sub(r"\s*\((Challenge Pearl)\)", "", p["title"]),
        "difficulty": (e or {}).get("difficulty", QUARTER_DIFFICULTY[quarter]),
        "is_core": True,
        "minutes": p["estimated_minutes"],
        "xp": 10,
        "concept_tags": (e or {}).get("concept_tags", [kebab(p["title"], 3).replace("-", "_")]),
        "interest_tags": (e or {}).get("interest_tags", []),
        "prerequisites": [],
        "spark": {
            "hook": (e or {}).get("hook", intro),
            "concept": p["concept_markdown"],
            "narration": (intro + " " + plain(p["concept_markdown"])).strip(),
            "parent_tip": (e or {}).get("parent_tip", PARENT_TIP[subject]),
        },
        "check": {"type": "multiple_choice", "pass_percent": 75, "items": items},
        "review": {"minutes": 5, "items": (e or {}).get("review", [])},
    }
    if e and e.get("cpa"):
        out["spark"]["cpa"] = e["cpa"]
    if e:
        append_items(items, e.get("items", []))
    out["check"]["type"] = KIND_TYPE[items[0]["kind"]]
    out["depth"] = "full" if e else "outline"
    out["_src"] = pid
    return out

def mine_pearl(slug, his_ids=()):
    p = json.loads(json.dumps(mine_p[slug]))
    p["_old"] = slug
    p["depth"] = "full"
    for h in his_ids:
        append_items(p["check"]["items"], [convert_q(q) for q in his_p[h][0]["av_assessment_json"]["questions"]])
    return p

RUBRIC = {
    "Conceptual Accuracy": ("concept", "Is the core idea right?"),
    "Real-World Transfer": ("transfer", "Can he use it when the twist changes the problem?"),
    "Articulation": ("articulation", "Can he explain why, in his own words?"),
}

def his_osce(chid, prefix):
    o = his_ch[chid]["osce_station"]
    rubric = []
    for r in o["rubric_criteria_json"]:
        key, prompt = RUBRIC[r["criterion"]]
        rubric.append({"key": key, "label": r["criterion"], "prompt": prompt, "max": 2, "levels": {
            "0": "Not yet, even with a hint. Model it, then retry in a week.",
            "1": "Partly there: gets it with one hint, or explains only part of it.",
            "2": r["guide"],
        }})
    return {
        "slug": f"{prefix}-osce-{kebab(o['title'].replace("'s", "s"))}",
        "title": o["title"],
        "minutes": 10,
        "xp": 25,
        "setup": "Lay out: " + "; ".join(o["materials_list"]) + ". Read the scenario aloud and let him work without hints. Ask the twist only after his first answer.",
        "scenario_prompt": o["scenario_prompt"],
        "materials": o["materials_list"],
        "twist_question": o["twist_question"],
        "rubric": rubric,
    }

def renumber(subject, chapters):
    """chapters: list of (chapter dict, tail). Sets slugs, remaps prerequisites."""
    old_to_new = {}
    order = {}
    for ci, (ch, tail) in enumerate(chapters, 1):
        prefix = f"{subject}-{ci}"
        ch["slug"] = f"{prefix}-{tail}"
        for pi, p in enumerate(ch["pearls"], 1):
            t = re.sub(r"^[a-z]+-\d+-\d+-", "", p["_old"]) if "_old" in p else p["slug"]
            new = f"{prefix}-{pi}-{t}"
            if "_old" in p:
                old_to_new[p["_old"]] = new
            p["slug"] = new
            order[new] = len(order)
        for o in ch["osce_stations"]:
            o["slug"] = re.sub(r"^[a-z]+-(?:\d+|x)-osce-", f"{prefix}-osce-", o["slug"])
    return old_to_new, order

def build():
    remap, order = {}, {}
    result = {}
    for subject in SUBJECTS:
        chapters = []
        if subject == "digital":
            for ch in base["digital"]["chapters"]:
                ch = json.loads(json.dumps(ch))
                ch["pearls"] = [mine_pearl(p["slug"], DIGITAL_MERGE.get(p["slug"], [])) for p in ch["pearls"]]
                for chid in DIGITAL_EXTRA_OSCE.get(ch["slug"], []):
                    ch["osce_stations"].append(his_osce(chid, "digital-x"))
                    ch["standards"] += [standard(s) for s in his_ch[chid]["target_standards"]]
                for src in {h for hs in DIGITAL_MERGE.values() for h in hs}:
                    pass
                chapters.append((ch, re.sub(r"^digital-\d+-", "", ch["slug"])))
        else:
            for spec in PLAN[subject]:
                h = his_ch[spec["his"]]
                m = mine_c.get(spec["mine"]) if spec["mine"] else None
                q = h["quarter"]
                pearls = []
                for entry in spec["pearls"]:
                    stretch = entry[-1] == "stretch"
                    kind = entry[0]
                    if kind == "m":
                        p = mine_pearl(entry[1])
                    elif kind == "mh":
                        p = mine_pearl(entry[1], [entry[2]])
                    else:
                        p = his_pearl(entry[1], subject, q)
                    p["is_core"] = not stretch
                    pearls.append(p)
                if not any(p["is_core"] for p in pearls):
                    pearls[0]["is_core"] = True
                prefix = f"{subject}-x"
                oscs = [his_osce(e[1], prefix) if e[0] == "h" else json.loads(json.dumps(mine_o[e[1]])) for e in spec["osce"]]
                standards = (m["standards"] if m else []) + [standard(s) for s in h["target_standards"]]
                title = re.sub(r"\s*\(.*?\)", "", h["title"])
                ch = {
                    "slug": "",
                    "title": title,
                    "summary": m["summary"] if m and spec["mine"] and not spec.get("tail") else " ".join(f"{p['title']}." for p in pearls),
                    "big_idea": BIG_IDEA.get(spec["his"]) or (m["big_idea"] if m else title),
                    "quarter": q,
                    "standards": standards,
                    "pearls": pearls,
                    "osce_stations": oscs,
                }
                tail = spec.get("tail") or re.sub(r"^[a-z]+-\d+-", "", spec["mine"])
                chapters.append((ch, tail))
        chapters.sort(key=lambda c: c[0]["quarter"])
        r, o = renumber(subject, chapters)
        remap.update(r)
        order.update({k: (SUBJECTS.index(subject), v) for k, v in o.items()})
        result[subject] = [c for c, _ in chapters]

    # Prerequisites: remap, keep only ones that come earlier in the same subject (or other subjects),
    # and chain each new Pearl to the one before it in its chapter.
    for subject, chapters in result.items():
        for ch in chapters:
            prev = None
            for p in ch["pearls"]:
                pre = []
                for x in p.get("prerequisites", []):
                    n = remap.get(x)
                    if not n:
                        continue
                    if order[n][0] == order[p["slug"]][0] and order[n][1] >= order[p["slug"]][1]:
                        continue
                    pre.append(n)
                if "_src" in p and prev and not pre and p["is_core"]:
                    pre = [prev]
                p["prerequisites"] = pre
                p.pop("_old", None)
                p.pop("_src", None)
                if p["is_core"]:
                    prev = p["slug"]
                # Spread review minutes and pass rule consistently.
                p["check"]["pass_percent"] = 75

    for subject in SUBJECTS:
        doc = dict(base[subject])
        doc["chapters"] = result[subject]
        if subject != "digital":
            hs = next(s for s in full["subjects"] if s["slug"] == subject)
            doc["approach"] = doc["approach"] if "approach" in doc else hs["description"]
        (OUT / f"{subject}.json").write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n")
        n = sum(len(c["pearls"]) for c in result[subject])
        o = sum(1 for c in result[subject] for p in c["pearls"] if p["depth"] == "outline")
        print(f"{subject}: {len(result[subject])} chapters, {n} pearls ({o} outline)")

build()
