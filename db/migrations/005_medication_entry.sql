-- Medication entry (strip scan, typed entry, batch tray, reminders).
-- Run in the Supabase SQL editor after 001 and 002. Safe to run twice.

-- ── Pre-check (first, so a failure leaves the database untouched) ───────────
-- The one-open-row index below cannot be created if two open rows for the same patient and
-- product already exist, and by then the statements above it would already have run. Say so up
-- front, naming an offender, before anything changes.

do $$
declare dup record;
begin
  for dup in
    select patient_id, coalesce(brand_id::text, 'raw:' || lower(raw_name)) as product, count(*) as n
    from patient_medications
    where status in ('pending','active')
    group by 1, 2 having count(*) > 1
    limit 5
  loop
    raise exception 'Cannot add the one-open-row index: patient % has % open rows for %. Stop or delete the extras first.',
      dup.patient_id, dup.n, dup.product;
  end loop;
end $$;

-- ── Widen the vocabularies ──────────────────────────────────────────────────

alter table patient_medications drop constraint if exists patient_medications_status_check;
alter table patient_medications add constraint patient_medications_status_check
  check (status in ('pending','active','completed','stopped'));

alter table patient_medications drop constraint if exists patient_medications_entry_source_check;
alter table patient_medications add constraint patient_medications_entry_source_check
  check (entry_source in ('ocr','voice','manual','doctor','pharmacy','abdm','strip'));

alter table patient_medications drop constraint if exists patient_medications_resolution_source_check;
alter table patient_medications add constraint patient_medications_resolution_source_check
  check (resolution_source in ('seed','cdci','llm','user_confirmed','strip_printed','unresolved'));

-- ── New columns ─────────────────────────────────────────────────────────────

alter table patient_medications add column if not exists verification        jsonb;
alter table patient_medications add column if not exists custom_composition  jsonb;
alter table patient_medications add column if not exists strip_photo_path    text;
alter table patient_medications add column if not exists reminder_times      text[];
alter table patient_medications add column if not exists reminders_enabled   boolean not null default false;
alter table patient_medications add column if not exists prescribed_by       text;

-- ── One open row per patient and product ────────────────────────────────────
-- Stops a re-upload or a double add from counting one medicine twice. Different
-- brands sharing a salt are different products, so the duplicate-salt finding
-- still fires for them.

create unique index if not exists pm_one_open_row on patient_medications
  (patient_id, (coalesce(brand_id::text, 'raw:' || lower(raw_name))))
  where status in ('pending','active');

-- ── Writes must target a patient the caller can see ─────────────────────────
-- 001's policy only checked that user_id was the caller, so any user who knew a patient's id could
-- insert rows against it; with the open-row index above, those rows would then block that patient's
-- real owner. The subquery on patients runs with the caller's row level security, so it only finds
-- patients the caller may see.

drop policy if exists "own medications" on patient_medications;
create policy "own medications" on patient_medications
  for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from patients p where p.id = patient_medications.patient_id)
  );

-- ── Search functions ────────────────────────────────────────────────────────
-- PostgREST cannot call similarity() or the % operator, so search goes through
-- functions. They run as the caller; the tables they read are public-read.

create or replace function match_brands(q text, min_sim real default 0.45, lim int default 5)
returns table (
  id uuid, name text, normalized_name text, manufacturer text,
  source text, confidence numeric, similarity real
)
language sql stable
set search_path = public, extensions
as $$
  select b.id, b.name, b.normalized_name, b.manufacturer, b.source, b.confidence,
         similarity(b.normalized_name, q) as similarity
  from brands b
  where b.normalized_name % q
    and similarity(b.normalized_name, q) >= min_sim
  order by similarity desc
  limit lim
$$;

create or replace function search_medicines(q text, lim int default 8)
returns table (kind text, id uuid, label text, detail text, rank real)
language sql stable
set search_path = public, extensions
as $$
  with bm as (
    select b.id, b.name, b.manufacturer,
           (case when b.normalized_name like q || '%' then 1.0 else 0.0 end
             + similarity(b.normalized_name, q))::real as rank
    from brands b
    where b.normalized_name like q || '%' or b.normalized_name % q
    order by 4 desc, b.name
    limit lim
  ),
  sm as (
    select s.id, s.name,
           (case when s.name like q || '%' then 1.0 else 0.0 end
             + similarity(s.name, q))::real as rank
    from salts s
    where s.name like q || '%' or s.name % q
    order by 3 desc, s.name
    limit lim
  ),
  merged as (
    select 'brand'::text as kind, bm.id, bm.name as label,
           concat_ws(' · ',
             (select string_agg(
                s.name || coalesce(' ' || trim_scale(bs.strength_mg)::text || ' ' || bs.unit, ''),
                ' + ' order by s.name)
                from brand_salts bs join salts s on s.id = bs.salt_id
               where bs.brand_id = bm.id),
             bm.manufacturer) as detail,
           bm.rank
    from bm
    union all
    select 'salt'::text, sm.id, sm.name, 'generic', sm.rank from sm
  )
  select kind, id, label, detail, rank from merged order by rank desc, label limit lim
$$;
