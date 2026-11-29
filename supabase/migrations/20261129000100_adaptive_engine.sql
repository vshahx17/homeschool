-- =============================================================================
-- Luminary Quest — Adaptive engine
--
-- Goal: keep each child at a constant, comfortable level of challenge.
--   * Consistently strong AND happy  → accelerate: harder Pearls, skip ahead, longer gaps
--   * Struggling OR stressed         → consolidate: easier Pearls, slower pace, shorter gaps
--   * Always: a 5-smiley feeling check after every Pearl / OSCE / session
--   * Always: mastered concepts resurface intermittently (expanding intervals)
--
-- Signals in:   pearl_attempts (accuracy), osce_logs (rubric), feedback_checkins (mood 1–5),
--               child_interests (what they love, used to pick themes and optional Pearls)
-- State kept:   child_subject_pacing (one row per child × subject)
-- Signals out:  review_queue (remediation + reinforcement), effective_pacing view
--               (Sprint 2's Today's Queue picks Pearls whose difficulty matches the target)
-- =============================================================================

create type public.pacing_mode      as enum ('accelerate', 'steady', 'consolidate');
create type public.review_kind      as enum ('remediation', 'reinforcement');
create type public.feedback_context as enum ('pearl', 'osce', 'review', 'session', 'diagnostic');

-- -----------------------------------------------------------------------------
-- Curriculum metadata the engine selects on
-- -----------------------------------------------------------------------------
alter table public.pearls
  add column difficulty            smallint not null default 3 check (difficulty between 1 and 5),
  add column is_core               boolean  not null default true,   -- false = stretch / enrichment Pearl
  add column concept_tags          text[]   not null default '{}',   -- e.g. {'place_value','mental_math'}
  add column interest_tags         text[]   not null default '{}',   -- e.g. {'space','dinosaurs'}
  add column prerequisite_pearl_ids uuid[]  not null default '{}';
create index pearls_concept_tags_idx  on public.pearls using gin (concept_tags);
create index pearls_interest_tags_idx on public.pearls using gin (interest_tags);

-- -----------------------------------------------------------------------------
-- Interests (Diagnostic Day 4 inventory, parent edits, and engagement signals)
-- -----------------------------------------------------------------------------
create table public.child_interests (
  child_id    uuid not null references public.children(id) on delete cascade,
  tag         text not null check (tag ~ '^[a-z0-9_]+$'),
  weight      smallint not null default 3 check (weight between 1 and 5),
  source      text not null default 'parent' check (source in ('diagnostic', 'parent', 'engagement')),
  updated_at  timestamptz not null default now(),
  primary key (child_id, tag)
);

-- -----------------------------------------------------------------------------
-- 5-smiley feedback: 1 = 😢 very sad … 5 = 😄 very happy
-- -----------------------------------------------------------------------------
create table public.feedback_checkins (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  context     public.feedback_context not null,
  pearl_id    uuid references public.pearls(id) on delete set null,
  osce_id     uuid references public.osce_stations(id) on delete set null,
  rating      smallint not null check (rating between 1 and 5),
  note        text,                 -- optional words from the child or parent
  voice_url   text,                 -- optional recorded "why"
  created_at  timestamptz not null default now()
);
create index feedback_checkins_child_idx on public.feedback_checkins(child_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Pacing state per child × subject
-- -----------------------------------------------------------------------------
create table public.child_subject_pacing (
  child_id            uuid not null references public.children(id) on delete cascade,
  subject_id          uuid not null references public.subjects(id) on delete cascade,
  mode                public.pacing_mode not null default 'steady',
  difficulty_target   numeric(2,1) not null default 3.0 check (difficulty_target between 1 and 5),
  accuracy_ema        numeric(5,2),          -- exponential moving average of scores, 0–100
  mood_ema            numeric(3,2),          -- exponential moving average of smiley ratings, 1–5
  signals_count       integer not null default 0,
  streak_high         smallint not null default 0,  -- consecutive "strong and happy" signals
  streak_low          smallint not null default 0,  -- consecutive "struggling or stressed" signals
  parent_override     public.pacing_mode,           -- parent can pin a mode; wins over the engine
  parent_notes        text,
  last_mode_change_at timestamptz,
  updated_at          timestamptz not null default now(),
  primary key (child_id, subject_id)
);
create trigger child_subject_pacing_updated_at before update on public.child_subject_pacing
  for each row execute function public.set_updated_at();

-- What the planner should actually use.
create or replace view public.effective_pacing
with (security_invoker = true) as
select p.child_id, p.subject_id, s.slug as subject_slug,
       coalesce(p.parent_override, p.mode) as mode,
       p.difficulty_target, p.accuracy_ema, p.mood_ema, p.signals_count,
       (p.parent_override is not null) as is_overridden
from public.child_subject_pacing p
join public.subjects s on s.id = p.subject_id;

-- -----------------------------------------------------------------------------
-- Reinforcement scheduling
-- -----------------------------------------------------------------------------
alter table public.student_progress
  add column reinforcement_step smallint not null default 0,  -- index into the interval ladder
  add column times_reinforced   integer  not null default 0;

alter table public.review_queue
  add column kind          public.review_kind not null default 'remediation',
  add column interval_days smallint not null default 7;

-- Expanding gaps after mastery: 3 → 10 → 30 → 60 → 120 days (then every 120).
-- Accelerate stretches gaps ×1.5; consolidate shortens them ×0.6.
create or replace function public.reinforcement_interval(p_step smallint, p_mode public.pacing_mode)
returns smallint
language sql
immutable
as $$
  select greatest(2, round(
    (array[3, 10, 30, 60, 120])[least(p_step, 4) + 1]
    * case p_mode when 'accelerate' then 1.5 when 'consolidate' then 0.6 else 1.0 end
  ))::smallint;
$$;

-- -----------------------------------------------------------------------------
-- The pacing rules. Called with a score (0–100), a mood (1–5), or both.
--   strong signal: score ≥ 90 and mood (if known) ≥ 4
--   weak signal:   score < 60, or mood ≤ 2
--   3 strong in a row  → accelerate, difficulty +0.5
--   2 weak in a row    → consolidate, difficulty −0.5
--   mood = 1 (😢)      → consolidate immediately (stress safety valve)
--   back in the middle band (accuracy 70–90, mood ≥ 3) → steady
-- -----------------------------------------------------------------------------
create or replace function public.update_pacing(
  p_child_id uuid, p_subject_id uuid, p_score numeric, p_mood numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a constant numeric := 0.3;     -- EMA weight of the newest signal
  r public.child_subject_pacing%rowtype;
  v_strong boolean;
  v_weak boolean;
  v_new_mode public.pacing_mode;
begin
  if p_subject_id is null then return; end if;

  insert into public.child_subject_pacing (child_id, subject_id)
    values (p_child_id, p_subject_id)
  on conflict do nothing;

  select * into r from public.child_subject_pacing
   where child_id = p_child_id and subject_id = p_subject_id for update;

  if p_score is not null then
    r.accuracy_ema := case when r.accuracy_ema is null then p_score else round(a * p_score + (1 - a) * r.accuracy_ema, 2) end;
  end if;
  if p_mood is not null then
    r.mood_ema := case when r.mood_ema is null then p_mood else round(a * p_mood + (1 - a) * r.mood_ema, 2) end;
  end if;

  v_strong := p_score is not null and p_score >= 90 and coalesce(p_mood, r.mood_ema, 4) >= 4;
  v_weak   := (p_score is not null and p_score < 60) or (p_mood is not null and p_mood <= 2);

  r.streak_high := case when v_strong then r.streak_high + 1 when v_weak then 0 else r.streak_high end;
  r.streak_low  := case when v_weak   then r.streak_low  + 1 when v_strong then 0 else r.streak_low end;
  v_new_mode := r.mode;

  if p_mood is not null and p_mood <= 1 then
    v_new_mode := 'consolidate';
    r.difficulty_target := greatest(1, r.difficulty_target - 0.5);
    r.streak_low := 0;
    r.streak_high := 0;
  elsif r.streak_low >= 2 then
    v_new_mode := 'consolidate';
    r.difficulty_target := greatest(1, r.difficulty_target - 0.5);
    r.streak_low := 0;
  elsif r.streak_high >= 3 then
    v_new_mode := 'accelerate';
    r.difficulty_target := least(5, r.difficulty_target + 0.5);
    r.streak_high := 0;
  elsif r.mode <> 'steady'
        and r.accuracy_ema between 70 and 90
        and coalesce(r.mood_ema, 3) >= 3
        and not v_strong and not v_weak then
    v_new_mode := 'steady';
  end if;

  update public.child_subject_pacing set
    accuracy_ema        = r.accuracy_ema,
    mood_ema            = r.mood_ema,
    signals_count       = r.signals_count + 1,
    streak_high         = r.streak_high,
    streak_low          = r.streak_low,
    difficulty_target   = r.difficulty_target,
    mode                = v_new_mode,
    last_mode_change_at = case when v_new_mode <> r.mode then now() else r.last_mode_change_at end
  where child_id = p_child_id and subject_id = p_subject_id;
end;
$$;

create or replace function public.subject_of_pearl(p_pearl_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select c.subject_id from public.pearls p join public.chapters c on c.id = p.chapter_id where p.id = p_pearl_id;
$$;

create or replace function public.subject_of_osce(p_osce_id uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select c.subject_id from public.osce_stations o join public.chapters c on c.id = o.chapter_id where o.id = p_osce_id;
$$;

-- -----------------------------------------------------------------------------
-- Replace the Sprint 1 attempt handler with the adaptive version.
--   Pass (≥ 75%): mastered; close open reviews; schedule the next reinforcement.
--   Miss (< 75%): needs_review; remediation in 7 days; reinforcement ladder restarts.
--   Either way: feed the score into pacing.
-- -----------------------------------------------------------------------------
create or replace function public.handle_pearl_attempt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_passed boolean := new.score_percent >= 75;
  v_today date := (new.attempted_at at time zone 'UTC')::date;
  v_subject uuid := public.subject_of_pearl(new.pearl_id);
  v_mode public.pacing_mode;
  v_step smallint;
  v_interval smallint;
  v_xp smallint;
  v_was_mastered boolean;
begin
  perform public.update_pacing(new.child_id, v_subject, new.score_percent, null);

  select coalesce(parent_override, mode) into v_mode
    from public.child_subject_pacing where child_id = new.child_id and subject_id = v_subject;
  v_mode := coalesce(v_mode, 'steady');

  select status = 'mastered', reinforcement_step into v_was_mastered, v_step
    from public.student_progress where child_id = new.child_id and pearl_id = new.pearl_id;
  v_step := case when v_passed then coalesce(v_step, 0) else 0 end;
  v_interval := case when v_passed then public.reinforcement_interval(v_step, v_mode) else 7 end;

  insert into public.student_progress as sp
    (child_id, pearl_id, status, av_score, best_score, attempts, next_review_date, last_attempt_at,
     completed_at, reinforcement_step, times_reinforced)
  values
    (new.child_id, new.pearl_id,
     case when v_passed then 'mastered' else 'needs_review' end::public.progress_status,
     new.score_percent, new.score_percent, 1,
     v_today + v_interval,
     new.attempted_at,
     case when v_passed then new.attempted_at end,
     case when v_passed then least(v_step + 1, 4) else 0 end,
     case when v_passed and new.is_review then 1 else 0 end)
  on conflict (child_id, pearl_id) do update set
    status             = excluded.status,
    av_score           = excluded.av_score,
    best_score         = greatest(coalesce(sp.best_score, 0), excluded.best_score),
    attempts           = sp.attempts + 1,
    next_review_date   = excluded.next_review_date,
    last_attempt_at    = excluded.last_attempt_at,
    completed_at       = coalesce(sp.completed_at, excluded.completed_at),
    reinforcement_step = excluded.reinforcement_step,
    times_reinforced   = sp.times_reinforced + excluded.times_reinforced;

  update public.review_queue
     set status = 'completed', completed_at = now()
   where child_id = new.child_id and pearl_id = new.pearl_id and status = 'pending';

  insert into public.review_queue (child_id, source, pearl_id, kind, interval_days, due_date, trigger_score)
    values (new.child_id, 'pearl', new.pearl_id,
            case when v_passed then 'reinforcement' else 'remediation' end::public.review_kind,
            v_interval, v_today + v_interval, new.score_percent);

  if v_passed and not coalesce(v_was_mastered, false) then
    select xp_reward into v_xp from public.pearls where id = new.pearl_id;
    insert into public.xp_events (child_id, amount, reason, ref_id)
      values (new.child_id, coalesce(v_xp, 10), 'pearl_mastered', new.pearl_id);
  elsif not v_passed then
    -- Effort counts: a small XP nudge for trying, so a low score never feels like a loss.
    insert into public.xp_events (child_id, amount, reason, ref_id)
      values (new.child_id, 2, 'effort_bonus', new.pearl_id);
  end if;

  return new;
end;
$$;

create or replace function public.handle_osce_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total smallint := new.concept_score + new.transfer_score + new.articulation_score;
  v_xp smallint;
begin
  perform public.update_pacing(new.child_id, public.subject_of_osce(new.osce_id), round(v_total * 100.0 / 6, 2), null);

  update public.review_queue
     set status = 'completed', completed_at = now()
   where child_id = new.child_id and osce_id = new.osce_id and status = 'pending';

  if v_total < 4 then
    insert into public.review_queue (child_id, source, osce_id, kind, interval_days, due_date, trigger_score)
      values (new.child_id, 'osce', new.osce_id, 'remediation', 7,
              (new.performed_at at time zone 'UTC')::date + 7, v_total);
  end if;

  select xp_reward into v_xp from public.osce_stations where id = new.osce_id;
  insert into public.xp_events (child_id, amount, reason, ref_id)
    values (new.child_id, coalesce(v_xp, 25), 'osce_completed', new.osce_id);
  return new;
end;
$$;

-- Smiley ratings feed mood into pacing. A whole-session rating applies to every
-- subject the child has started, so a stressful day slows everything down.
create or replace function public.handle_feedback_checkin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subject uuid;
begin
  v_subject := coalesce(public.subject_of_pearl(new.pearl_id), public.subject_of_osce(new.osce_id));
  if v_subject is not null then
    perform public.update_pacing(new.child_id, v_subject, null, new.rating);
  elsif new.context = 'session' then
    for v_subject in select subject_id from public.child_subject_pacing where child_id = new.child_id loop
      perform public.update_pacing(new.child_id, v_subject, null, new.rating);
    end loop;
  end if;
  return new;
end;
$$;

create trigger feedback_checkins_after_insert
  after insert on public.feedback_checkins
  for each row execute function public.handle_feedback_checkin();

-- Recreate the due list so it carries the new columns.
drop view if exists public.due_reviews;
create view public.due_reviews
with (security_invoker = true) as
select rq.*,
       coalesce(p.title, o.title) as item_title,
       coalesce(pc.subject_id, oc.subject_id) as subject_id
from public.review_queue rq
left join public.pearls p         on p.id = rq.pearl_id
left join public.chapters pc      on pc.id = p.chapter_id
left join public.osce_stations o  on o.id = rq.osce_id
left join public.chapters oc      on oc.id = o.chapter_id
where rq.status = 'pending' and rq.due_date <= current_date;

-- -----------------------------------------------------------------------------
-- RLS
-- -----------------------------------------------------------------------------
alter table public.child_interests      enable row level security;
alter table public.feedback_checkins    enable row level security;
alter table public.child_subject_pacing enable row level security;

create policy child_interests_all on public.child_interests
  for all to authenticated
  using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));

create policy feedback_checkins_select on public.feedback_checkins
  for select to authenticated using (public.can_access_child(child_id));
create policy feedback_checkins_insert on public.feedback_checkins
  for insert to authenticated with check (public.can_access_child(child_id));

-- Pacing is written by triggers; parents may read it and set parent_override / notes.
create policy child_subject_pacing_select on public.child_subject_pacing
  for select to authenticated using (public.can_access_child(child_id));
create policy child_subject_pacing_update on public.child_subject_pacing
  for update to authenticated
  using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));

revoke all on function public.update_pacing(uuid, uuid, numeric, numeric) from public, anon, authenticated;
