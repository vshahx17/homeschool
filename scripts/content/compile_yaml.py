#!/usr/bin/env python3
"""
Compile the compact YAML curriculum sources into the app's JSON format.

  python3 -I scripts/content/compile_yaml.py            # all grades under source/
  npm run seed:check                                     # then validate

Sources: src/content/curriculum/source/grade-<g>/<subject>.yaml, or a <subject>/ folder
         with _subject.yaml and one NNN-<chapter>.yaml per chapter
Output:  src/content/curriculum/grade-<g>/<subject>.json

Chapters are numbered along the grade continuum: if Grade 2 math has 8 chapters,
Grade 3 math starts at chapter 9 (slugs math-9-…), so every subject is one path.

Item shorthand (one string per question):
  "? prompt | choice | *correct | choice :: explain ;; hint"   multiple choice
  "# prompt = 42 cm :: explain ;; hint"                         number (unit optional)
  "> prompt | first | second | third :: explain"                put in order
  "~ prompt | Bucket A: x, y / Bucket B: z :: explain"          sort into buckets
  "@ prompt | look for | look for"                              say it aloud
Pearl keys: t title, d difficulty, m minutes, x stretch, tags, int, hook, idea,
  cpa [concrete, pictorial, abstract], tip, q check items, r review items, ext,
  k [Lumi's coaching, spoken to the child: "plain = Lumi says", "do: hands-on step", "ask: thinking question"].
OSCE keys: t, set, ask, mat, tw, r [what a 2 looks like for concept, transfer, articulation], ext.
  An r entry may be a {prompt, "0", "1", "2"} map to override the question and the generic 0 and 1 levels.
Overrides (rarely needed): pearl xp, narr (narration), pre [pearl ids; another subject as "math:arrays-scaling"], type (check type),
  depth: outline; OSCE m, xp; chapter sum. An item may be a full JSON object instead of shorthand.
"""
import json, re, sys, unicodedata
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
CUR = ROOT / "src/content/curriculum"
SRC = CUR / "source"
ORDER = ["pre_k", "k", "1", "2", "3", "4", "5", "6", "7", "8"]
KIND_TYPE = {"choice": "multiple_choice", "number": "drag_drop", "order": "drag_drop", "sort": "drag_drop", "voice": "voice_response"}
RUBRIC = [
    ("concept", "Conceptual Accuracy", "Is the core idea right?"),
    ("transfer", "Real-World Transfer", "Can he use it when the twist changes the problem?"),
    ("articulation", "Articulation", "Can he explain why, in his own words?"),
]


def kebab(s, words=4):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().replace("'s", "s")
    s = re.sub(r"\(.*?\)", "", s).lower().replace("&", " ")
    w = [x for x in re.split(r"[^a-z0-9]+", s) if x and x not in ("the", "a", "an", "of", "and", "vs", "to", "with", "for", "in", "on")]
    return "-".join(w[:words])


def plain(md):
    return re.sub(r"[*`_#]", "", md)


def split_tail(body):
    """'x :: explain ;; hint' -> (x, explain, hint)"""
    hint = None
    if " ;; " in body:
        body, hint = body.split(" ;; ", 1)
    explain = ""
    if " :: " in body:
        body, explain = body.split(" :: ", 1)
    return body.strip(), explain.strip(), hint.strip() if hint else None


def item(raw, where):
    if isinstance(raw, dict):  # full form, for kinds the shorthand can't express (balance, visuals)
        return raw
    raw = raw.strip()
    sigil, body = raw[0], raw[1:].strip()
    main, explain, hint = split_tail(body)
    out = None
    if sigil == "?":
        parts = [p.strip() for p in main.split(" | ")]
        prompt, choices = parts[0], parts[1:]
        answer = [i for i, c in enumerate(choices) if c.startswith("*")]
        if len(answer) != 1:
            sys.exit(f"{where}: choice item needs exactly one *answer: {raw}")
        choices = [c.lstrip("*").strip() for c in choices]
        out = {"kind": "choice", "prompt": prompt, "choices": choices, "answer": answer[0]}
    elif sigil == "#":
        prompt, ans = main.rsplit(" = ", 1)
        m = re.match(r"^(-?[\d.]+)\s*(.*)$", ans.strip())
        if not m:
            sys.exit(f"{where}: number item needs '= <number>': {raw}")
        out = {"kind": "number", "prompt": prompt.strip(), "answer": float(m.group(1)) if "." in m.group(1) else int(m.group(1))}
        if m.group(2):
            out["unit"] = m.group(2)
    elif sigil == ">":
        parts = [p.strip() for p in main.split(" | ")]
        out = {"kind": "order", "prompt": parts[0], "items": parts[1:]}
    elif sigil == "~":
        prompt, rest = main.split(" | ", 1)
        buckets = []
        for b in rest.split(" / "):
            label, items = b.split(":", 1)
            buckets.append({"label": label.strip(), "items": [x.strip() for x in items.split(",") if x.strip()]})
        out = {"kind": "sort", "prompt": prompt.strip(), "buckets": buckets}
    elif sigil == "@":
        parts = [p.strip() for p in main.split(" | ")]
        return {"kind": "voice", "prompt": parts[0], "look_for": parts[1:]}
    else:
        sys.exit(f"{where}: unknown item sigil {sigil!r}: {raw}")
    if hint:
        out["hint"] = hint
    out["explain"] = explain or "Talk through why together."
    return out


def standard(s):
    if ": " in s:
        f, r = s.split(": ", 1)
        return {"framework": f.strip(), "ref": r.strip()}
    return {"framework": "Cross-curricular", "ref": s}


def lower_grade_chapters(subject, grade):
    n = 0
    for g in ORDER[: ORDER.index(grade)]:
        f = CUR / f"grade-{g}" / f"{subject}.json"
        if f.exists():
            n += len(json.loads(f.read_text())["chapters"])
    return n


SCALAR = re.compile(r"^(\s*(?:- )?)(t|id|hook|idea|tip|set|ask|tw|ext|sum|title): (.*)$")


def quote_scalars(text):
    """Let authors write prose (with colons) without YAML quoting."""
    out = []
    for line in text.splitlines():
        m = SCALAR.match(line)
        if m and m.group(3) and m.group(3)[0] not in "'\"[>|":
            line = f"{m.group(1)}{m.group(2)}: '" + m.group(3).replace("'", "''") + "'"
        out.append(line)
    return "\n".join(out)


def coach_step(k, where):
    """Lumi's kid-level coaching: "do: ..." is a hands-on step, "ask: ..." a thinking question, else Lumi says it."""
    if not isinstance(k, str) or not k.strip():
        sys.exit(f"{where}: coach steps (k) must be strings")
    m = re.match(r"^(do|ask):\s*(.+)$", k.strip(), re.S)
    return {"kind": m.group(1), "text": m.group(2).strip()} if m else {"kind": "say", "text": k.strip()}


def resolve_prereqs(chapters, subject, grade):
    """`pre` entries are pearl ids (the slug's tail), so they survive renumbering."""
    known = []
    for g in ORDER[: ORDER.index(grade)]:
        f = CUR / f"grade-{g}" / f"{subject}.json"
        if f.exists():
            known += [p["slug"] for c in json.loads(f.read_text())["chapters"] for p in c["pearls"]]
    known += [p["slug"] for c in chapters for p in c["pearls"]]
    tails = {}
    for s in known:
        tails.setdefault(re.sub(r"^[a-z]+-\d+-\d+-", "", s), s)
    for c in chapters:
        for p in c["pearls"]:
            fixed = []
            for pre in p["prerequisites"]:
                # Another subject's Pearl is named "subject:id" and resolved after every file compiles.
                slug = pre if (":" in pre or pre in known or re.match(r"^[a-z]+-\d+-\d+-", pre)) else tails.get(pre)
                if not slug:
                    sys.exit(f"{p['slug']}: unknown prerequisite {pre!r}")
                fixed.append(slug)
            p["prerequisites"] = fixed


def load_source(path: Path):
    """A subject is either one <subject>.yaml, or a <subject>/ folder holding _subject.yaml
    (subject, title, approach) plus one file per chapter, compiled in file-name order."""
    if path.is_file():
        return yaml.safe_load(quote_scalars(path.read_text()))
    doc = yaml.safe_load(quote_scalars((path / "_subject.yaml").read_text()))
    doc["chapters"] = []
    for f in sorted(path.glob("[0-9]*.yaml")):
        ch = yaml.safe_load(quote_scalars(f.read_text()))
        doc["chapters"].append(ch)
    return doc


def compile_file(path: Path, grade: str):
    doc = load_source(path)
    subject = doc["subject"]
    offset = lower_grade_chapters(subject, grade)
    chapters = []
    for ci, ch in enumerate(doc["chapters"], offset + 1):
        prefix = f"{subject}-{ci}"
        pearls, prev = [], None
        for pi, p in enumerate(ch["p"], 1):
            where = f"{prefix} pearl {pi} ({p.get('t')})"
            slug = f"{prefix}-{pi}-{p.get('id') or kebab(p['t'])}"
            core = not p.get("x")
            checks = [item(q, where) for q in p["q"]]
            spark = {"hook": p["hook"], "concept": p["idea"], "narration": p.get("narr") or (p["hook"] + " " + plain(p["idea"])).strip(), "parent_tip": p["tip"]}
            if p.get("cpa"):
                c = p["cpa"]
                spark["cpa"] = {"concrete": c[0], "pictorial": c[1], "abstract": c[2]}
            out = {
                "slug": slug,
                "title": p["t"],
                "difficulty": p.get("d", 3),
                "is_core": core,
                "minutes": p.get("m", 15),
                "xp": p.get("xp", 10 if core else 15),
                "concept_tags": p.get("tags", [kebab(p["t"], 3).replace("-", "_")]),
                "interest_tags": p.get("int", []),
                "prerequisites": p["pre"] if "pre" in p else ([prev] if prev else []),
                "spark": spark,
                "check": {"type": p.get("type") or KIND_TYPE[checks[0]["kind"]], "pass_percent": 75, "items": checks},
                "review": {"minutes": 5, "items": [item(q, where + " review") for q in p.get("r", [])]},
                "depth": p.get("depth", "full"),
            }
            if p.get("ext"):
                out["extension"] = p["ext"]
            if p.get("k"):
                out["coach"] = [coach_step(k, where) for k in p["k"]]
            pearls.append(out)
            if core:
                prev = slug
        oscs = []
        for o in ch["o"]:
            r = o["r"]
            oscs.append({
                "slug": f"{prefix}-osce-{o.get('id') or kebab(o['t'])}",
                "title": o["t"],
                "minutes": o.get("m", 10),
                "xp": o.get("xp", 25),
                "setup": o["set"],
                "scenario_prompt": o["ask"],
                "materials": o["mat"],
                "twist_question": o["tw"],
                "rubric": [
                    {"key": k, "label": label, "prompt": r[i].get("prompt", prompt) if isinstance(r[i], dict) else prompt, "max": 2, "levels": {d: r[i][d] for d in "012"} if isinstance(r[i], dict) else {
                        "0": "Not yet, even with a hint. Model it, then retry in a week.",
                        "1": "Partly there: gets it with one hint, or explains only part of it.",
                        "2": r[i],
                    }}
                    for i, (k, label, prompt) in enumerate(RUBRIC)
                ],
                **({"extension": o["ext"]} if o.get("ext") else {}),
            })
        chapters.append({
            "slug": f"{prefix}-{ch.get('id') or kebab(ch['t'], 3)}",
            "title": ch["t"],
            "summary": ch.get("sum") or " ".join(f"{p['title']}." for p in pearls),
            "big_idea": ch["idea"],
            "quarter": ch["qtr"],
            "standards": [standard(s) for s in ch.get("std", [])],
            "pearls": pearls,
            "osce_stations": oscs,
        })
    resolve_prereqs(chapters, subject, grade)
    out = {"subject": subject, "grade_level": grade, "title": doc["title"], "approach": doc["approach"], "chapters": chapters}
    dest = CUR / f"grade-{grade}" / f"{subject}.json"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    n = sum(len(c["pearls"]) for c in chapters)
    print(f"grade {grade} {subject}: chapters {offset + 1}–{offset + len(chapters)}, {n} pearls")


def main():
    for gdir in sorted(SRC.glob("grade-*"), key=lambda p: ORDER.index(p.name[6:])):
        grade = gdir.name[6:]
        for f in sorted([*gdir.glob("*.yaml"), *(d for d in gdir.iterdir() if d.is_dir())]):
            compile_file(f, grade)
    link_cross_subject()


def link_cross_subject():
    """Resolve "math:arrays-scaling" style prerequisites now that every subject is compiled."""
    files = sorted(CUR.glob("grade-*/*.json"))
    docs = {f: json.loads(f.read_text()) for f in files}
    tails = {}
    for d in docs.values():
        for c in d["chapters"]:
            for p in c["pearls"]:
                tails.setdefault((d["subject"], re.sub(r"^[a-z]+-\d+-\d+-", "", p["slug"])), p["slug"])
    for f, d in docs.items():
        changed = False
        for c in d["chapters"]:
            for p in c["pearls"]:
                for i, pre in enumerate(p["prerequisites"]):
                    if ":" in pre:
                        subj, pid = pre.split(":", 1)
                        if (subj, pid) not in tails:
                            sys.exit(f"{p['slug']}: unknown prerequisite {pre!r}")
                        p["prerequisites"][i] = tails[(subj, pid)]
                        changed = True
        if changed:
            f.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
