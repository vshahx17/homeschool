-- =============================================================================
-- Luminary Quest — grade continuum
--
-- Grades 2, 3 and 4 form one path per subject. A child's grade picks where each
-- subject starts; after that they simply keep going into the next grade's
-- chapters. A parent can move the start per subject.
-- =============================================================================

alter table public.child_subject_pacing
  add column entry_chapter_slug text;

comment on column public.child_subject_pacing.entry_chapter_slug is
  'Chapter (slug) this subject starts at on the grade continuum. Null = first chapter of the child''s grade.';
