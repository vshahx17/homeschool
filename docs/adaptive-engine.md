# Adaptive engine

The aim is a constant, comfortable level of challenge: never redundant, never overwhelming.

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

## How later sprints use it

- **Sprint 2**: Today's Queue picks the next Pearls whose `difficulty` is closest to the subject's target. In accelerate mode it skips core Pearls the child already shows mastery of and adds stretch Pearls (`is_core = false`); in consolidate it adds a review and an easier Pearl. Interest tags break ties.
- **Sprint 3**: smiley check-in after every Pearl; reinforcement reviews appear as short warm-ups mixed into the day.
- **Sprint 4**: Mission Control pacing dashboard (trend of accuracy and mood, per subject) with the parent override switch.
