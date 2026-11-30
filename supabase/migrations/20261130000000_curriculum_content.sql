-- =============================================================================
-- Luminary Quest — Sprint 2: curriculum content + diagnostic placement
--
--   * Fifth subject: Digital Making & Technology (computing, coding, circuits,
--     3D modeling, 3D printing)
--   * Stable slugs on chapters / pearls / OSCE stations, so the JSON seeder can
--     upsert content without touching a child's attempts or progress
--   * Quarter + big idea on chapters, setup + extension on OSCE stations
--   * Diagnostic placement: per-subject tiers on the session, and an RPC that
--     applies them (child tier, starting difficulty per subject, interests)
-- =============================================================================

insert into public.subjects (slug, title, island_name, color_theme, icon, sort_order) values
  ('digital', 'Digital Making & Technology', 'Circuit Cove', 'sky', 'chip', 5)
on conflict (slug) do update set title = excluded.title, island_name = excluded.island_name,
  color_theme = excluded.color_theme, icon = excluded.icon, sort_order = excluded.sort_order;

-- Science no longer owns computational thinking; keep its title in step with the app.
update public.subjects set title = 'Applied Science & Engineering' where slug = 'science';

-- -----------------------------------------------------------------------------
-- Content columns
-- -----------------------------------------------------------------------------
alter table public.chapters
  add column slug     text unique check (slug ~ '^[a-z0-9-]+$'),
  add column quarter  smallint check (quarter between 1 and 4),
  add column big_idea text;

alter table public.pearls
  add column slug               text unique check (slug ~ '^[a-z0-9-]+$'),
  add column prerequisite_slugs text[] not null default '{}';

alter table public.osce_stations
  add column slug      text unique check (slug ~ '^[a-z0-9-]+$'),
  add column setup     text,
  add column extension text;

-- -----------------------------------------------------------------------------
-- Diagnostic placement
-- -----------------------------------------------------------------------------
alter table public.diagnostic_sessions
  add column domain_scores      jsonb not null default '{}'::jsonb,  -- {"math_spatial": 80, ...} percent of max
  add column subject_placements jsonb not null default '{}'::jsonb,  -- {"math": {"tier": "tier_3_gifted", "difficulty_target": 3.5}, ...}
  add column interests          text[] not null default '{}';

-- Applies a completed diagnostic: sets the child's overall tier, each subject's
-- starting difficulty target (keeping the engine's mode at 'steady'), and the
-- interest tags from Day 4. Safe to call again after a re-run of the diagnostic.
create or replace function public.apply_diagnostic_placement(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.diagnostic_sessions%rowtype;
  k text;
  v jsonb;
  t text;
begin
  if not public.can_access_diagnostic_session(p_session_id) then
    raise exception 'not allowed';
  end if;
  select * into s from public.diagnostic_sessions where id = p_session_id;
  if s.recommended_tier is null then
    raise exception 'diagnostic has no recommended tier yet';
  end if;

  update public.children set tier_placement = s.recommended_tier where id = s.child_id;

  for k, v in select * from jsonb_each(s.subject_placements) loop
    insert into public.child_subject_pacing (child_id, subject_id, difficulty_target, mode)
    select s.child_id, sub.id, least(5, greatest(1, (v->>'difficulty_target')::numeric)), 'steady'
    from public.subjects sub where sub.slug = k
    on conflict (child_id, subject_id) do update
      set difficulty_target = excluded.difficulty_target, mode = 'steady',
          streak_high = 0, streak_low = 0, last_mode_change_at = now();
  end loop;

  foreach t in array s.interests loop
    insert into public.child_interests (child_id, tag, weight, source)
    values (s.child_id, t, 5, 'diagnostic')
    on conflict (child_id, tag) do update set weight = greatest(public.child_interests.weight, 5), source = 'diagnostic', updated_at = now();
  end loop;
end;
$$;

revoke all on function public.apply_diagnostic_placement(uuid) from public, anon;
grant execute on function public.apply_diagnostic_placement(uuid) to authenticated;

-- Parents can pin a subject's pace before the engine has created its row.
create policy child_subject_pacing_insert on public.child_subject_pacing
  for insert to authenticated with check (public.can_access_child(child_id));
