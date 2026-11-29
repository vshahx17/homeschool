# Luminary Quest

A parent-guided, stress-free enrichment curriculum as a Progressive Web App, for Mac and iPhone with synced progress.

- **Kid Mode ("Quest Hub")**: island world map, XP, badges, 5-smiley feeling check-ins.
- **Parent Mode ("Mission Control")**, behind a PIN: Today's 75-minute queue, subject roadmap, Entry-Point Diagnostic, Junior OSCE rubric, family profiles.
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

Row Level Security is on for every table: a family only ever sees its own children. Curriculum is read-only to the app and written by the seeder (Sprint 2) with the service role.

## Install on iPhone

Open the deployed site in Safari, tap **Share → Add to Home Screen**. It opens full-screen with its own icon. On Mac, use Safari **File → Add to Dock** or Chrome **Install**.

## Sprints

1. **Foundation** (this): scaffold, PWA, schema + adaptive engine, profile picker, PIN-protected mode switch, navigation shells.
2. Mission Control + curriculum seeder (Diagnostic + Chapter 1 of all four subjects), Today's Queue driven by pacing.
3. Quest Hub + AV engine: Pearl viewer with narration, drag-and-drop, balance scale, voice answers, smiley check-in after every Pearl.
4. OSCE runner with photo/audio, mastery heatmap, review resurfacer, pacing dashboard with parent override.
