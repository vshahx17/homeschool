-- =============================================================================
-- Luminary Quest — Lumi, the AI learning helper
--
-- Parents switch Lumi on per child and choose what it may do. Every question the
-- child asks, and every answer, is logged here so a parent can read it. Messages
-- the safety screen flags (sensitive, off limits, a safety concern, personal
-- information) are marked for the parent's attention.
--
-- The Claude API key lives only in the server environment (ANTHROPIC_API_KEY);
-- nothing here holds it.
-- =============================================================================

alter table public.children
  add column lumi_settings jsonb not null default
    '{"enabled": false, "curious": true, "coach": true, "dailyLimit": 25, "readAloud": true}'::jsonb;

comment on column public.children.lumi_settings is
  'Parent controls for Lumi: enabled (off by default), curious (Ask Lumi), coach (hints in lessons), dailyLimit, readAloud.';

create type public.lumi_mode as enum ('curious', 'coach');
create type public.lumi_category as enum ('ok', 'sensitive', 'off_limits', 'safety_concern', 'personal_info');

create table public.lumi_messages (
  id          uuid primary key default gen_random_uuid(),
  child_id    uuid not null references public.children(id) on delete cascade,
  mode        public.lumi_mode not null,
  pearl_slug  text,
  question    text not null check (char_length(question) <= 2000),
  answer      text not null check (char_length(answer) <= 8000),
  category    public.lumi_category not null default 'ok',
  flagged     boolean not null default false,
  reason      text,
  seen_by_parent boolean not null default false,
  created_at  timestamptz not null default now()
);
create index lumi_messages_child_idx on public.lumi_messages(child_id, created_at desc);
create index lumi_messages_flagged_idx on public.lumi_messages(child_id) where flagged and not seen_by_parent;

alter table public.lumi_messages enable row level security;

create policy lumi_messages_select on public.lumi_messages
  for select to authenticated using (public.can_access_child(child_id));
create policy lumi_messages_insert on public.lumi_messages
  for insert to authenticated with check (public.can_access_child(child_id));
-- Parents mark flagged messages as read; nothing else about a log entry changes.
create policy lumi_messages_update on public.lumi_messages
  for update to authenticated using (public.can_access_child(child_id)) with check (public.can_access_child(child_id));
