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

Content is JSON in `src/content/curriculum/` (types in `src/lib/curriculum/types.ts`). The app bundles it, so Mission Control works offline and before Supabase is wired; the seeder loads the same files into the database.

```bash
npm run seed:check   # validate every subject + the diagnostic, print totals
npm run seed:sql     # write supabase/seed.sql (idempotent upsert by slug; run after the migrations)
npm test             # engine + planner + content tests
```

- Year 1 (advanced Grade 2–3): 36 chapters, 121 Pearls, 50 OSCE stations, Q1–Q4.
- Each Pearl: hook, concept spark, Concrete → Pictorial → Abstract steps, parent tip, AV check (pass at 75%), 5-minute review set, optional extension. Pearls marked `depth: "outline"` come straight from the year plan with its questions and are deepened before their quarter.
- Each chapter ends with an OSCE station (setup, materials, scenario, twist, 3 × 0–2 rubric); later stations are alternates used for 7-day OSCE reviews.
- `scripts/import/build_full.py` rebuilt the year from the full Q1–Q4 plan, merging it with the hand-written Pearls. It's kept for reference; edit the JSON directly from now on.

## Install on iPhone

Open the deployed site in Safari, tap **Share → Add to Home Screen**. It opens full-screen with its own icon. On Mac, use Safari **File → Add to Dock** or Chrome **Install**.

## Sprints

1. **Foundation**: scaffold, PWA, schema + adaptive engine, profile picker, PIN-protected mode switch, navigation shells.
2. **Mission Control + curriculum** (this): full-year content for five subjects, diagnostic runner and placement, Today's Queue from the planner, roadmap, OSCE scoring, JSON → SQL seeder.
3. Quest Hub + AV engine: Pearl viewer with narration, drag-and-drop, balance scale, voice answers, smiley check-in after every Pearl.
4. OSCE runner with photo/audio, mastery heatmap, review resurfacer, pacing dashboard with parent override.
