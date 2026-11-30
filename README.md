# Luminary Quest

A parent-guided, stress-free enrichment curriculum as a Progressive Web App, for Mac and iPhone with synced progress.

- **Kid Mode ("Quest Hub")**: island world map, XP, badges, 5-smiley feeling check-ins.
- **Parent Mode ("Mission Control")**, behind a PIN: Today's 75-minute queue planned by the adaptive engine (lesson script, answer key, log score + smiley), subject roadmap with mastery, the 4-day Entry-Point Diagnostic runner with placement, Junior OSCE stations with rubric scoring, family profiles.
- **Five subjects**: Math & Logic, ELA & Rhetoric, Science & Engineering, Global Humanities, and Digital Making (computing, coding, circuits, 3D modeling, 3D printing).
- **Multi-child, multi-grade**: each child has a name, age and grade level (Pre-K to Grade 8), and chapters are tagged by grade, so a younger sibling gets their own path.
- **Adaptive engine** (in the database): pacing per child × subject speeds up after strong, happy streaks and slows down after struggles or sad check-ins. Missed work (Pearl < 75%, OSCE < 4/6) returns in 7 days; mastered Pearls resurface at 3 → 10 → 30 → 60 → 120 days. See [`docs/adaptive-engine.md`](docs/adaptive-engine.md).

Stack: Next.js 15 (App Router, TypeScript), Tailwind CSS 4, Framer Motion, Supabase (Postgres, Auth, Storage), Vercel.

## Run it

```bash
npm install
npm run dev            # http://localhost:3000
```

With no Supabase keys the app runs in **on-device mode**: profiles, PIN and check-ins are saved in the browser. Add keys to sync across devices:

```bash
cp .env.example .env.local   # then fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
```

## Database

Migrations live in `supabase/migrations/`. Apply them with the Supabase CLI (`supabase db push`) or paste them, in order, into the SQL editor.

| Migration | What it adds |
| --- | --- |
| `…000000_initial_schema.sql` | Families, guardians, PIN (hashed, rate-limited), children, grade levels, subjects → chapters → pearls, OSCE stations, attempts, progress, OSCE logs (3 × 0–2 = 6), review queue, XP ledger, badges, diagnostic, storage bucket, RLS |
| `…000100_adaptive_engine.sql` | 5-smiley feedback, pacing per child × subject, interest tags, pearl difficulty / concept tags, expanding reinforcement intervals |
| `20261130000000_curriculum_content.sql` | Digital Making subject, slugs / quarter / big idea on content, diagnostic domain scores + per-subject placement, `apply_diagnostic_placement` RPC |

Row Level Security is on for every table: a family only ever sees its own children. Curriculum is read-only to the app and written by the seeder (`supabase/seed.sql`) with the service role.

## Curriculum

Content lives in `src/content/curriculum/` (types in `src/lib/curriculum/types.ts`). The app bundles it, so Mission Control works offline and before Supabase is wired; the seeder loads the same files into the database.

### One continuum, not separate years

Each subject is a single path: Grade 2's chapters, then Grade 3's, then Grade 4's, numbered straight through (Grade 2 math is chapters 1–8, Grade 3 math starts at chapter 9). The child's grade only sets the **entry point** for each subject; after that they keep going across grade lines at their own pace. The entry is saved the first time a subject is worked on, so changing the child's grade later never skips work. A parent can move one subject's start from the roadmap (**Start here**), for example to run math a year ahead.

| Grade band (advanced scope) | Chapters | Pearls | OSCE stations |
| --- | ---: | ---: | ---: |
| Grade 2 (2–3) | 36 | 121 | 50 |
| Grade 3 (3–4) | 33 | 108 | 33 |
| Grade 4 (4–5) | 40 | 147 | 40 |

### Standards

Every chapter maps at least 4 standards from at least 3 framework families, including an international one (Cambridge, Singapore or IB): CCSS, NGSS, C3 and California HSS, CSTA and ISTE as the national core, plus gifted programs (Beast Academy, MCT, MathCounts, Junior Great Books, William & Mary and others) where they apply. `npm run seed:check` enforces it. The full audit is [docs/standards-map.md](docs/standards-map.md).

### Authoring

Every grade is written as compact YAML in `src/content/curriculum/source/grade-<g>/<subject>.yaml` and compiled to JSON. One line per question:

```
"? prompt | choice | *correct | choice :: explanation ;; hint"   multiple choice
"# prompt = 42 cm :: explanation"                                  number (unit optional)
"> prompt | first | second | third"                                put in order
"~ prompt | Bucket A: x, y / Bucket B: z"                          sort into buckets
"@ prompt | look for | look for"                                   say it aloud
```

```bash
python3 -I scripts/content/compile_yaml.py   # YAML → JSON for every grade under source/
python3 -I scripts/content/standards_map.py  # rewrite docs/standards-map.md
npm run seed:check   # validate every subject + the diagnostic, print totals
npm run seed:sql     # write supabase/seed.sql (idempotent upsert by slug; run after the migrations)
npm test             # engine, planner, continuum and content tests
```

- Each Pearl: hook, concept spark, Concrete → Pictorial → Abstract steps, parent tip, AV check (pass at 75%), 5-minute review set, optional extension. Pearls marked `depth: "outline"` come straight from the year plan with its questions and are deepened before their quarter.
- Each chapter ends with an OSCE station (setup, materials, scenario, twist, 3 × 0–2 rubric); later stations are alternates used for 7-day OSCE reviews.
- The JSON files are build output: edit the YAML. `scripts/import/build_full.py` first built Grade 2 from the full Q1–Q4 plan and is kept for reference only.

## Lumi (guided lessons and the AI helper)

Every Pearl plays as a guided lesson spoken to the child, and an optional Claude-powered helper answers curiosity questions and gives Socratic hints. Set `ANTHROPIC_API_KEY` on the server to enable it; parents switch it on per child. Setup and the safety design: [docs/lumi.md](docs/lumi.md).

## Install on iPhone

Open the deployed site in Safari, tap **Share → Add to Home Screen**. It opens full-screen with its own icon. On Mac, use Safari **File → Add to Dock** or Chrome **Install**.

## Sprints

1. **Foundation**: scaffold, PWA, schema + adaptive engine, profile picker, PIN-protected mode switch, navigation shells.
2. **Mission Control + curriculum** (this): full-year content for five subjects, diagnostic runner and placement, Today's Queue from the planner, roadmap, OSCE scoring, JSON → SQL seeder.
3. Quest Hub + AV engine: Pearl viewer with narration, drag-and-drop, balance scale, voice answers, smiley check-in after every Pearl.
4. OSCE runner with photo/audio, mastery heatmap, review resurfacer, pacing dashboard with parent override.
