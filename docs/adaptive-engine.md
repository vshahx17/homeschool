# Adaptive engine

The aim is a constant, comfortable level of challenge: never redundant, never overwhelming.

## Where a child starts

Each subject is one continuum across grades (see the README). `withGradeEntries` sets each subject's entry to the first chapter of the child's grade; everything before it is `before_start` and never gates prerequisites. The entry is saved on the first recorded result (`child_subject_pacing.entry_chapter_slug`), and a parent can move it per subject with `setEntry`. From there `currentChapterIndex` simply walks forward, so finishing Grade 3 rolls straight into Grade 4.

## Signals

| Signal | Source | Scale |
| --- | --- | --- |
| Accuracy | `pearl_attempts.score_percent`, OSCE total ÷ 6 | 0–100 |
| Feeling | `feedback_checkins.rating` (5 smileys, sad → happy) | 1–5 |
| Interests | `child_interests` (Diagnostic Day 4, parent, engagement) | weight 1–5 |
| Content | `pearls.difficulty`, `concept_tags`, `interest_tags`, `is_core` | |

A smiley check-in is asked after every Pearl, OSCE and session. Every answer is thanked equally, so the child learns honesty is what counts.

## Pacing (per child × subject)

`child_subject_pacing` keeps moving averages of accuracy and mood, and two streak counters. Rules (in `update_pacing`):

| Condition | Result |
| --- | --- |
| 3 in a row of score ≥ 90 with mood ≥ 4 | **accelerate**, difficulty target +0.5 |
| 2 in a row of score < 60 or mood ≤ 2 | **consolidate**, difficulty target −0.5 |
| A single 😢 (mood 1) | **consolidate** immediately |
| Back to accuracy 70–90 and mood ≥ 3 | **steady** |
| Parent sets `parent_override` | that mode wins (`effective_pacing` view) |

A whole-session check-in applies to every subject, so a hard day slows everything down.

## Repetition

- **Remediation**: Pearl < 75% or OSCE < 4/6 → 5-minute review in 7 days.
- **Reinforcement**: every mastered Pearl comes back at 3 → 10 → 30 → 60 → 120 days. Accelerate stretches the gaps ×1.5, consolidate shortens them ×0.6. Missing a reinforcement restarts the ladder.

## Today's queue (`src/lib/learning/engine.ts` → `planDay`)

The engine is mirrored in TypeScript so the planner runs on the device. Weekdays are about 75 minutes:

| Block | Minutes | What goes in it |
| --- | --- | --- |
| Warm-up | 10 | Snack + oral spark, or a due reinforcement review (intermittent repetition) |
| Core Pearl A | 25 | Math & Logic, every day |
| Core Pearl B | 25 | Mon/Thu ELA · Tue Science · Wed Digital Making · Fri Humanities |
| OSCE or AV check | 15 | Wed/Fri OSCE when all core Pearls of a chapter are mastered, otherwise a mixed AV check of the week |
| Close | 1 | Smiley check-in |

Inside a subject block:

- **Consolidate**: one new Pearl plus a confidence review of something mastered.
- **Steady**: exactly one new Pearl. One new idea per block is the default load.
- **Accelerate**: up to two new Pearls. Pearls well below the target (≤ target − 1.5) shrink to 3-minute quick checks, and a stretch Pearl is added, ranked by the child's interests. This is how a child who keeps overperforming meets new ideas sooner instead of redoing easy ones.
- Pearls come from the current chapter (the first with an untried core Pearl). The rest of the block is **mixed practice**: one question each from up to 3 Pearls he has already learned in that subject, chosen to be spaced (closest to 2, 7, 21 and 60 days since last seen) and interleaved (different chapters). Before anything has been learned, it falls back to hands-on practice (the CPA concrete step or the extension). One new Pearl a day is why a full year needs about 150 math, 70 ELA and 36 Pearls in each other subject.
- Due remediation reviews come first in their subject's block.

## Placement (`computePlacement`)

Each diagnostic day scores a domain (0–2 per task, as % of max). Subjects blend domains (Digital = ½ math + ½ science, Humanities = 60% language + 40% science, …). ≥ 79% → Tier 3 (level 3.5), ≥ 45% → Tier 2 (3.0), otherwise Tier 1 (2.5). A Day 4 executive-function score under 50% starts every subject half a level gentler. Applying a placement resets each subject to steady at its level and adds the chosen interests.

## How later sprints use it

- **Sprint 3**: smiley check-in after every Pearl; reinforcement reviews appear as short warm-ups mixed into the day.
- **Sprint 4**: Mission Control pacing dashboard (trend of accuracy and mood, per subject) with the parent override switch.
