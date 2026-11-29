-- =============================================================================
-- Luminary Quest — Sprint 1 initial schema
--
-- Model:
--   auth.users ──< family_members >── families ──< children
--   subjects ──< chapters ──< pearls
--                chapters ──< osce_stations
--   children ──< pearl_attempts   (every attempt, append-only)
--   children ──< student_progress (one row per child × pearl, kept current by trigger)
--   children ──< osce_logs        (3 criteria × 0–2 = 6 points)
--   children ──< review_queue     (spaced repetition: pearl < 75% or OSCE < 4/6 → +7 days)
--
-- Multi-child + multi-grade: every child has a grade_level, and every chapter is
-- tagged with the grade_level it targets, so a Pre-K sibling and a Grade 2 child
-- share one family and one curriculum table set.
--
-- Security: RLS is on for every table. Family data is visible only to members of
-- that family. Curriculum is readable by any signed-in user and writable only by
-- the service role (the Sprint 2 seeder). The parent PIN hash lives in a table
-- with no client policies at all and is only touched through SECURITY DEFINER RPCs.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.family_role      as enum ('owner', 'guardian');
create type public.tier_placement   as enum ('tier_1_solid', 'tier_2_accelerated', 'tier_3_gifted');
create type public.progress_status  as enum ('locked', 'active', 'mastered', 'needs_review');
create type public.assessment_type  as enum ('multiple_choice', 'drag_drop', 'balance_scale', 'voice_response', 'interactive_svg');
create type public.review_source    as enum ('pearl', 'osce');
create type public.review_status    as enum ('pending', 'completed', 'skipped');
create type public.diagnostic_domain as enum ('math_spatial', 'language_verbal', 'science_systems', 'executive_curiosity');

-- -----------------------------------------------------------------------------
-- Shared trigger: updated_at
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- =============================================================================
-- FAMILY & PROFILES
-- =============================================================================

create table public.families (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  timezone    text not null default 'America/Los_Angeles',
  settings    jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger families_updated_at before update on public.families
  for each row execute function public.set_updated_at();

create table public.family_members (
  family_id   uuid not null references public.families(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        public.family_role not null default 'guardian',
  created_at  timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index family_members_user_idx on public.family_members(user_id);

-- Parent Mode PIN. No RLS policies => unreadable from the client. Accessed only
-- through the SECURITY DEFINER functions further down.
create table public.family_secrets (
  family_id        uuid primary key references public.families(id) on delete cascade,
  parent_pin_hash  text not null,
  failed_attempts  smallint not null default 0,
  locked_until     timestamptz,
  updated_at       timestamptz not null default now()
);

-- Grade levels are data, not an enum, so new grades are an INSERT, not a migration.
create table public.grade_levels (
  code        text primary key,              -- 'pre_k', 'k', '1', '2', ...
  label       text not null,                 -- 'Pre-K Explorer', 'Grade 2', ...
  sort_order  smallint not null unique,
  typical_min_age smallint,
  typical_max_age smallint
);

create table public.children (
  id              uuid primary key default gen_random_uuid(),
  family_id       uuid not null references public.families(id) on delete cascade,
  name            text not null check (char_length(name) between 1 and 40),
  age             smallint not null check (age between 2 and 18),
  birth_date      date,
  grade_level     text not null references public.grade_levels(code),
  tier_placement  public.tier_placement,
  avatar_config   jsonb not null default '{}'::jsonb,
  xp_points       integer not null default 0 check (xp_points >= 0),
  daily_minutes_target smallint not null default 75 check (daily_minutes_target between 5 and 240),
  is_archived     boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index children_family_idx on public.children(family_id);
create trigger children_updated_at before update on public.children
  for each row execute function public.set_updated_at();

-- =============================================================================
-- CURRICULUM: subjects → chapters → pearls, chapters → OSCE stations
-- =============================================================================

create table public.subjects (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9_-]+$'),
  title        text not null,
  island_name  text,                          -- Quest Hub world-map name
  color_theme  text not null,                 -- design token key, e.g. 'amber'
  icon         text,
  sort_order   smallint not null default 0,
  created_at   timestamptz not null default now()
);

create table public.chapters (
  id                uuid primary key default gen_random_uuid(),
  subject_id        uuid not null references public.subjects(id) on delete cascade,
  grade_level       text not null references public.grade_levels(code),
  order_index       smallint not null,
  title             text not null,
  summary           text,
  target_standards  jsonb not null default '[]'::jsonb,   -- e.g. [{"framework":"IB_PYP","code":"..."},{"framework":"AoPS","code":"BA-2B"}]
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (subject_id, grade_level, order_index)
);
create index chapters_subject_grade_idx on public.chapters(subject_id, grade_level);
create trigger chapters_updated_at before update on public.chapters
  for each row execute function public.set_updated_at();

create table public.pearls (
  id                  uuid primary key default gen_random_uuid(),
  chapter_id          uuid not null references public.chapters(id) on delete cascade,
  order_index         smallint not null,
  title               text not null,
  concept_markdown    text not null default '',      -- Step 1: Concept Spark
  narration_text      text,                           -- TTS script (falls back to concept_markdown)
  audio_url           text,                           -- optional pre-rendered narration
  assessment_type     public.assessment_type not null default 'multiple_choice',
  av_assessment_json  jsonb not null default '{}'::jsonb, -- Step 2: Interactive AV Check
  review_variant_json jsonb,                          -- optional 5-minute review version
  estimated_minutes   smallint not null default 12 check (estimated_minutes between 1 and 60),
  xp_reward           smallint not null default 10,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (chapter_id, order_index)
);
create trigger pearls_updated_at before update on public.pearls
  for each row execute function public.set_updated_at();

create table public.osce_stations (
  id                   uuid primary key default gen_random_uuid(),
  chapter_id           uuid not null references public.chapters(id) on delete cascade,
  order_index          smallint not null default 1,
  title                text not null,               -- 'The Foster City Café'
  scenario_prompt      text not null,
  materials_list       text[] not null default '{}',
  twist_question       text,
  rubric_criteria_json jsonb not null default '[
    {"key":"concept",      "label":"Conceptual Accuracy", "max":2, "prompt":"Did they use the underlying principle correctly?"},
    {"key":"transfer",     "label":"Real-World Transfer", "max":2, "prompt":"Could they adapt when you introduced the twist?"},
    {"key":"articulation", "label":"Articulation",        "max":2, "prompt":"Could they explain why the solution worked, in their own words?"}
  ]'::jsonb,
  estimated_minutes    smallint not null default 5,
  xp_reward            smallint not null default 25,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (chapter_id, order_index)
);
create trigger osce_stations_updated_at before update on public.osce_stations
  for each row execute function public.set_updated_at();

-- Badges (gamification rewards effort, strategy and OSCE completion, not speed)
create table public.badges (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  description  text not null,
  icon         text,
  criteria     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);

-- =============================================================================
-- PROGRESS, ASSESSMENT & SPACED REPETITION
-- =============================================================================

-- Every attempt at a pearl's AV check (including 5-minute reviews). Append-only.
create table public.pearl_attempts (
  id             uuid primary key default gen_random_uuid(),
  child_id       uuid not null references public.children(id) on delete cascade,
  pearl_id       uuid not null references public.pearls(id) on delete cascade,
  score_percent  numeric(5,2) not null check (score_percent between 0 and 100),
  is_review      boolean not null default false,
  response_json  jsonb not null default '{}'::jsonb,
  media_url      text,                                 -- voice-recorded answer (Storage path)
  duration_seconds integer,
  attempted_at   timestamptz not null default now()
);
create index pearl_attempts_child_idx on public.pearl_attempts(child_id, attempted_at desc);
create index pearl_attempts_pearl_idx on public.pearl_attempts(pearl_id);

-- Current state per child × pearl (maintained by trigger from pearl_attempts,
-- but parents may also lock/unlock rows directly).
create table public.student_progress (
  id                uuid primary key default gen_random_uuid(),
  child_id          uuid not null references public.children(id) on delete cascade,
  pearl_id          uuid not null references public.pearls(id) on delete cascade,
  status            public.progress_status not null default 'locked',
  av_score          numeric(5,2) check (av_score between 0 and 100),
  best_score        numeric(5,2) check (best_score between 0 and 100),
  attempts          integer not null default 0,
  next_review_date  date,
  last_attempt_at   timestamptz,
  completed_at      timestamptz,
  updated_at        timestamptz not null default now(),
  unique (child_id, pearl_id)
);
create index student_progress_child_status_idx on public.student_progress(child_id, status);
create index student_progress_review_idx on public.student_progress(child_id, next_review_date)
  where next_review_date is not null;
create trigger student_progress_updated_at before update on public.student_progress
  for each row execute function public.set_updated_at();

-- Junior OSCE station grades: 3 criteria × 0–2 points = 6 max.
create table public.osce_logs (
  id                  uuid primary key default gen_random_uuid(),
  child_id            uuid not null references public.children(id) on delete cascade,
  osce_id             uuid not null references public.osce_stations(id) on delete cascade,
  concept_score       smallint not null check (concept_score between 0 and 2),
  transfer_score      smallint not null check (transfer_score between 0 and 2),
  articulation_score  smallint not null check (articulation_score between 0 and 2),
  total_score         smallint generated always as (concept_score + transfer_score + articulation_score) stored,
  is_review           boolean not null default false,
  parent_notes        text,
  media_url           text,                     -- primary photo/audio (Storage path)
  media_urls          text[] not null default '{}', -- any additional captures
  graded_by           uuid references auth.users(id) on delete set null default auth.uid(),
  performed_at        timestamptz not null default now()
);
create index osce_logs_child_idx on public.osce_logs(child_id, performed_at desc);

-- The spaced-repetition queue that "Today's Queue" reads from.
create table public.review_queue (
  id              uuid primary key default gen_random_uuid(),
  child_id        uuid not null references public.children(id) on delete cascade,
  source          public.review_source not null,
  pearl_id        uuid references public.pearls(id) on delete cascade,
  osce_id         uuid references public.osce_stations(id) on delete cascade,
  due_date        date not null,
  status          public.review_status not null default 'pending',
  trigger_score   numeric(5,2) not null,    -- the score that caused it (percent, or 0–6 for OSCE)
  estimated_minutes smallint not null default 5,
  created_at      timestamptz not null default now(),
  completed_at    timestamptz,
  check (
    (source = 'pearl' and pearl_id is not null and osce_id is null) or
    (source = 'osce'  and osce_id  is not null and pearl_id is null)
  )
);
-- At most one open review per child × item.
create unique index review_queue_one_pending_pearl on public.review_queue(child_id, pearl_id)
  where status = 'pending' and source = 'pearl';
create unique index review_queue_one_pending_osce on public.review_queue(child_id, osce_id)
  where status = 'pending' and source = 'osce';
create index review_queue_due_idx on public.review_queue(child_id, due_date) where status = 'pending';

-- Earned badges
create table public.child_badges (
  child_id   uuid not null references public.children(id) on delete cascade,
  badge_id   uuid not null references public.badges(id) on delete cascade,
  earned_at  timestamptz not null default now(),
  primary key (child_id, badge_id)
);

-- XP ledger, so totals are auditable and children.xp_points is a cache.
create table public.xp_events (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  amount      integer not null,
  reason      text not null,          -- 'pearl_mastered', 'osce_completed', 'effort_bonus', ...
  ref_id      uuid,
  created_at  timestamptz not null default now()
);
create index xp_events_child_idx on public.xp_events(child_id, created_at desc);

-- =============================================================================
-- ENTRY-POINT DIAGNOSTIC (4 evenings × 20 minutes)
-- =============================================================================

create table public.diagnostic_sessions (
  id                uuid primary key default gen_random_uuid(),
  child_id          uuid not null references public.children(id) on delete cascade,
  started_at        timestamptz not null default now(),
  completed_at      timestamptz,
  recommended_tier  public.tier_placement,
  parent_summary    text
);
create index diagnostic_sessions_child_idx on public.diagnostic_sessions(child_id);

create table public.diagnostic_results (
  id              uuid primary key default gen_random_uuid(),
  session_id      uuid not null references public.diagnostic_sessions(id) on delete cascade,
  day_number      smallint not null check (day_number between 1 and 4),
  domain          public.diagnostic_domain not null,
  item_key        text not null,                     -- e.g. 'balance_scale_1'
  score           smallint check (score between 0 and 2),
  observation     text,
  media_url       text,
  recorded_at     timestamptz not null default now(),
  unique (session_id, item_key)
);

-- =============================================================================
-- ACCESS HELPERS (SECURITY DEFINER so policies don't recurse through RLS)
-- =============================================================================

create or replace function public.is_family_member(p_family_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.family_members
    where family_id = p_family_id and user_id = auth.uid()
  );
$$;

create or replace function public.can_access_child(p_child_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.children c
    join public.family_members m on m.family_id = c.family_id
    where c.id = p_child_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.can_access_diagnostic_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.diagnostic_sessions s
    where s.id = p_session_id and public.can_access_child(s.child_id)
  );
$$;

-- =============================================================================
-- FAMILY RPCs (onboarding + Parent PIN)
-- =============================================================================

-- Creates a family, makes the caller its owner, and stores the hashed PIN.
create or replace function public.create_family(p_name text, p_pin text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_family_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_pin !~ '^[0-9]{4,8}$' then
    raise exception 'PIN must be 4–8 digits' using errcode = '22023';
  end if;

  insert into public.families (name) values (p_name) returning id into v_family_id;
  insert into public.family_members (family_id, user_id, role) values (v_family_id, auth.uid(), 'owner');
  insert into public.family_secrets (family_id, parent_pin_hash)
    values (v_family_id, crypt(p_pin, gen_salt('bf', 10)));
  return v_family_id;
end;
$$;

-- Checks the Parent Mode PIN. Locks for 5 minutes after 5 wrong tries.
create or replace function public.verify_parent_pin(p_family_id uuid, p_pin text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret public.family_secrets%rowtype;
  v_ok boolean;
begin
  if not public.is_family_member(p_family_id) then
    raise exception 'Not a member of this family' using errcode = '42501';
  end if;

  select * into v_secret from public.family_secrets where family_id = p_family_id for update;
  if not found then
    return false;
  end if;
  if v_secret.locked_until is not null and v_secret.locked_until > now() then
    raise exception 'Too many attempts. Try again in a few minutes.' using errcode = 'P0001';
  end if;

  v_ok := v_secret.parent_pin_hash = crypt(p_pin, v_secret.parent_pin_hash);

  if v_ok then
    update public.family_secrets
       set failed_attempts = 0, locked_until = null
     where family_id = p_family_id;
  else
    update public.family_secrets
       set failed_attempts = failed_attempts + 1,
           locked_until = case when failed_attempts + 1 >= 5 then now() + interval '5 minutes' else null end
     where family_id = p_family_id;
  end if;
  return v_ok;
end;
$$;

-- Changes the PIN. Requires the current PIN.
create or replace function public.set_parent_pin(p_family_id uuid, p_current_pin text, p_new_pin text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_new_pin !~ '^[0-9]{4,8}$' then
    raise exception 'PIN must be 4–8 digits' using errcode = '22023';
  end if;
  if not public.verify_parent_pin(p_family_id, p_current_pin) then
    raise exception 'Current PIN is incorrect' using errcode = '28000';
  end if;
  update public.family_secrets
     set parent_pin_hash = crypt(p_new_pin, gen_salt('bf', 10)), updated_at = now()
   where family_id = p_family_id;
end;
$$;

revoke all on function public.create_family(text, text) from public, anon;
revoke all on function public.verify_parent_pin(uuid, text) from public, anon;
revoke all on function public.set_parent_pin(uuid, text, text) from public, anon;
grant execute on function public.create_family(text, text) to authenticated;
grant execute on function public.verify_parent_pin(uuid, text) to authenticated;
grant execute on function public.set_parent_pin(uuid, text, text) to authenticated;

-- =============================================================================
-- SPACED-REPETITION ENGINE
--   Pearl  < 75%  → status needs_review, review due in 7 days
--   OSCE   < 4/6  → review due in 7 days
--   Passing a later attempt closes any open review for that item.
-- =============================================================================

create or replace function public.handle_pearl_attempt()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_passed boolean := new.score_percent >= 75;
  v_review_date date := (new.attempted_at at time zone 'UTC')::date + 7;
  v_xp smallint;
  v_was_mastered boolean;
begin
  select status = 'mastered' into v_was_mastered
    from public.student_progress where child_id = new.child_id and pearl_id = new.pearl_id;

  insert into public.student_progress as sp
    (child_id, pearl_id, status, av_score, best_score, attempts, next_review_date, last_attempt_at, completed_at)
  values
    (new.child_id, new.pearl_id,
     case when v_passed then 'mastered' else 'needs_review' end::public.progress_status,
     new.score_percent, new.score_percent, 1,
     case when v_passed then null else v_review_date end,
     new.attempted_at,
     case when v_passed then new.attempted_at end)
  on conflict (child_id, pearl_id) do update set
    status           = excluded.status,
    av_score         = excluded.av_score,
    best_score       = greatest(coalesce(sp.best_score, 0), excluded.best_score),
    attempts         = sp.attempts + 1,
    next_review_date = excluded.next_review_date,
    last_attempt_at  = excluded.last_attempt_at,
    completed_at     = coalesce(sp.completed_at, excluded.completed_at);

  if v_passed then
    update public.review_queue
       set status = 'completed', completed_at = now()
     where child_id = new.child_id and pearl_id = new.pearl_id and status = 'pending';

    if not coalesce(v_was_mastered, false) then
      select xp_reward into v_xp from public.pearls where id = new.pearl_id;
      insert into public.xp_events (child_id, amount, reason, ref_id)
        values (new.child_id, coalesce(v_xp, 10), 'pearl_mastered', new.pearl_id);
    end if;
  else
    insert into public.review_queue (child_id, source, pearl_id, due_date, trigger_score)
      values (new.child_id, 'pearl', new.pearl_id, v_review_date, new.score_percent)
    on conflict (child_id, pearl_id) where status = 'pending' and source = 'pearl'
      do update set due_date = excluded.due_date, trigger_score = excluded.trigger_score;

    -- Effort counts: a small XP nudge for trying, so a low score never feels like a loss.
    insert into public.xp_events (child_id, amount, reason, ref_id)
      values (new.child_id, 2, 'effort_bonus', new.pearl_id);
  end if;

  return new;
end;
$$;

create trigger pearl_attempts_after_insert
  after insert on public.pearl_attempts
  for each row execute function public.handle_pearl_attempt();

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
  if v_total < 4 then
    insert into public.review_queue (child_id, source, osce_id, due_date, trigger_score)
      values (new.child_id, 'osce', new.osce_id, (new.performed_at at time zone 'UTC')::date + 7, v_total)
    on conflict (child_id, osce_id) where status = 'pending' and source = 'osce'
      do update set due_date = excluded.due_date, trigger_score = excluded.trigger_score;
  else
    update public.review_queue
       set status = 'completed', completed_at = now()
     where child_id = new.child_id and osce_id = new.osce_id and status = 'pending';
  end if;

  -- Completing a station always earns XP: we reward showing up and explaining.
  select xp_reward into v_xp from public.osce_stations where id = new.osce_id;
  insert into public.xp_events (child_id, amount, reason, ref_id)
    values (new.child_id, coalesce(v_xp, 25), 'osce_completed', new.osce_id);

  return new;
end;
$$;

create trigger osce_logs_after_insert
  after insert on public.osce_logs
  for each row execute function public.handle_osce_log();

-- Keep children.xp_points in sync with the ledger.
create or replace function public.apply_xp_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.children
     set xp_points = greatest(0, xp_points + new.amount)
   where id = new.child_id;
  return new;
end;
$$;

create trigger xp_events_after_insert
  after insert on public.xp_events
  for each row execute function public.apply_xp_event();

-- Today's due reviews for a child (used by Mission Control "Today's Queue").
create or replace view public.due_reviews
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

-- =============================================================================
-- ROW LEVEL SECURITY
-- =============================================================================

alter table public.families           enable row level security;
alter table public.family_members     enable row level security;
alter table public.family_secrets     enable row level security;  -- intentionally no policies
alter table public.grade_levels       enable row level security;
alter table public.children           enable row level security;
alter table public.subjects           enable row level security;
alter table public.chapters           enable row level security;
alter table public.pearls             enable row level security;
alter table public.osce_stations      enable row level security;
alter table public.badges             enable row level security;
alter table public.pearl_attempts     enable row level security;
alter table public.student_progress   enable row level security;
alter table public.osce_logs          enable row level security;
alter table public.review_queue       enable row level security;
alter table public.child_badges       enable row level security;
alter table public.xp_events          enable row level security;
alter table public.diagnostic_sessions enable row level security;
alter table public.diagnostic_results enable row level security;

-- Families: members can read and rename. Creation goes through create_family().
create policy families_select on public.families
  for select to authenticated using (public.is_family_member(id));
create policy families_update on public.families
  for update to authenticated using (public.is_family_member(id)) with check (public.is_family_member(id));

-- Membership: you can see who is in your families. Owners can add/remove guardians.
create policy family_members_select on public.family_members
  for select to authenticated using (public.is_family_member(family_id));
create policy family_members_owner_insert on public.family_members
  for insert to authenticated with check (
    exists (select 1 from public.family_members m
            where m.family_id = family_members.family_id and m.user_id = auth.uid() and m.role = 'owner')
  );
create policy family_members_owner_delete on public.family_members
  for delete to authenticated using (
    exists (select 1 from public.family_members m
            where m.family_id = family_members.family_id and m.user_id = auth.uid() and m.role = 'owner')
  );

-- Reference + curriculum: read-only for signed-in users (writes via service role / seeder).
create policy grade_levels_read  on public.grade_levels  for select to authenticated using (true);
create policy subjects_read      on public.subjects      for select to authenticated using (true);
create policy chapters_read      on public.chapters      for select to authenticated using (true);
create policy pearls_read        on public.pearls        for select to authenticated using (true);
create policy osce_stations_read on public.osce_stations for select to authenticated using (true);
create policy badges_read        on public.badges        for select to authenticated using (true);

-- Children: full access within the family.
create policy children_all on public.children
  for all to authenticated
  using (public.is_family_member(family_id))
  with check (public.is_family_member(family_id));

-- Child-scoped tables: access through the child's family.
create policy pearl_attempts_select on public.pearl_attempts
  for select to authenticated using (public.can_access_child(child_id));
create policy pearl_attempts_insert on public.pearl_attempts
  for insert to authenticated with check (public.can_access_child(child_id));

create policy student_progress_all on public.student_progress
  for all to authenticated
  using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));

create policy osce_logs_all on public.osce_logs
  for all to authenticated
  using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));

create policy review_queue_all on public.review_queue
  for all to authenticated
  using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));

create policy child_badges_all on public.child_badges
  for all to authenticated
  using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));

-- XP ledger is read-only from the client; rows are written by triggers.
create policy xp_events_select on public.xp_events
  for select to authenticated using (public.can_access_child(child_id));

create policy diagnostic_sessions_all on public.diagnostic_sessions
  for all to authenticated
  using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));

create policy diagnostic_results_all on public.diagnostic_results
  for all to authenticated
  using (public.can_access_diagnostic_session(session_id))
  with check (public.can_access_diagnostic_session(session_id));

-- =============================================================================
-- STORAGE: private bucket for voice answers and OSCE photos.
-- Object paths are '<family_id>/<child_id>/<file>' so access follows the family.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('learning-media', 'learning-media', false, 26214400,
        array['image/jpeg','image/png','image/heic','image/webp','audio/webm','audio/mp4','audio/mpeg','audio/aac','video/mp4','video/quicktime'])
on conflict (id) do nothing;

create policy learning_media_select on storage.objects
  for select to authenticated
  using (bucket_id = 'learning-media'
         and public.is_family_member(((storage.foldername(name))[1])::uuid));
create policy learning_media_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'learning-media'
              and public.is_family_member(((storage.foldername(name))[1])::uuid));
create policy learning_media_update on storage.objects
  for update to authenticated
  using (bucket_id = 'learning-media'
         and public.is_family_member(((storage.foldername(name))[1])::uuid));
create policy learning_media_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'learning-media'
         and public.is_family_member(((storage.foldername(name))[1])::uuid));

-- =============================================================================
-- REFERENCE DATA (curriculum content itself is seeded in Sprint 2)
-- =============================================================================

insert into public.grade_levels (code, label, sort_order, typical_min_age, typical_max_age) values
  ('pre_k', 'Pre-K Explorer', 0, 3, 5),
  ('k',     'Kindergarten',   1, 5, 6),
  ('1',     'Grade 1',        2, 6, 7),
  ('2',     'Grade 2',        3, 7, 8),
  ('3',     'Grade 3',        4, 8, 9),
  ('4',     'Grade 4',        5, 9, 10),
  ('5',     'Grade 5',        6, 10, 11),
  ('6',     'Grade 6',        7, 11, 12),
  ('7',     'Grade 7',        8, 12, 13),
  ('8',     'Grade 8',        9, 13, 14);

insert into public.subjects (slug, title, island_name, color_theme, icon, sort_order) values
  ('math',       'Math & Logic',                   'Number Peaks',    'amber',  'sigma',   1),
  ('ela',        'ELA & Rhetoric',                 'Story Reef',      'coral',  'quill',   2),
  ('science',    'Applied Science & Engineering',  'Inventor''s Isle', 'teal',  'flask',   3),
  ('humanities', 'Global Humanities',              'Atlas Archipelago','violet','compass', 4);

insert into public.badges (slug, title, description, icon, criteria) values
  ('first-pearl',     'First Pearl',      'Finished your very first Pearl.',                       'pearl',   '{"pearls_completed":1}'),
  ('try-again-hero',  'Try-Again Hero',   'Came back to a tricky Pearl and gave it another go.',  'refresh', '{"review_completed":1}'),
  ('master-engineer', 'Master Engineer',  'Completed a Science & Engineering OSCE station.',       'gear',    '{"osce_subject":"science"}'),
  ('silver-tongue',   'Silver Tongue',    'Explained your thinking out loud in a voice answer.',   'mic',     '{"voice_responses":1}'),
  ('strategy-switch', 'Strategy Switcher','Tried a new strategy when you got stuck.',               'shuffle', '{"parent_awarded":true}');
