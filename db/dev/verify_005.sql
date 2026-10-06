\set ON_ERROR_STOP on
\pset pager off

-- Fixtures for the stubbed auth/patients tables.
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001') on conflict do nothing;
insert into patients (id) values ('00000000-0000-0000-0000-0000000000a1') on conflict do nothing;

-- Re-runnable: clear what an earlier run left behind.
delete from patient_medications where patient_id = '00000000-0000-0000-0000-0000000000a1';

-- 1. New status / sources are accepted.
insert into patient_medications (user_id, patient_id, raw_name, resolution_source, entry_source, status)
values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1',
        'Typed thing', 'strip_printed', 'strip', 'pending');

-- 2. A second open row for the same raw name is rejected.
do $$
begin
  insert into patient_medications (user_id, patient_id, raw_name, resolution_source, entry_source, status)
  values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1',
          'TYPED THING', 'unresolved', 'manual', 'active');
  raise exception 'FAIL: duplicate open row was accepted';
exception when unique_violation then
  raise notice 'ok: duplicate open row rejected';
end $$;

-- 3. A stopped row does not block a new open row.
update patient_medications set status = 'stopped' where raw_name = 'Typed thing';
insert into patient_medications (user_id, patient_id, raw_name, resolution_source, entry_source, status)
values ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1',
        'Typed thing', 'unresolved', 'manual', 'active');

-- 4. Two different brands sharing a salt are both allowed.
insert into patient_medications (user_id, patient_id, raw_name, brand_id, resolution_source, entry_source, status)
select '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1',
       name, id, 'seed', 'manual', 'active'
from brands where normalized_name in ('dolo 650', 'combiflam');

-- 5. match_brands: a near miss returns Dolo 650 first.
do $$
declare r record;
begin
  select * into r from match_brands('dolo 65', 0.3, 3) order by similarity desc limit 1;
  if r.normalized_name is distinct from 'dolo 650' then
    raise exception 'FAIL: match_brands best was %', r.normalized_name;
  end if;
  raise notice 'ok: match_brands(dolo 65) -> %', r.normalized_name;
end $$;

-- 6. search_medicines: prefix finds the brand with its composition, a typo still finds it,
--    and salts appear as generics.
do $$
declare r record;
begin
  select * into r from search_medicines('dolo', 8) where kind = 'brand' limit 1;
  if r.label is null or r.detail not like '%paracetamol%' then
    raise exception 'FAIL: search_medicines(dolo) -> %, %', r.label, r.detail;
  end if;
  raise notice 'ok: dolo -> % / %', r.label, r.detail;

  select * into r from search_medicines('combiflm', 8) where kind = 'brand' limit 1;
  if r.label is distinct from 'Combiflam' then
    raise exception 'FAIL: typo search returned %', r.label;
  end if;
  raise notice 'ok: combiflm -> %', r.label;

  select * into r from search_medicines('paracet', 8) where kind = 'salt' limit 1;
  if r.label is distinct from 'paracetamol' then
    raise exception 'FAIL: salt search returned %', r.label;
  end if;
  raise notice 'ok: paracet -> % (%)', r.label, r.detail;
end $$;

-- 7. Medications may only be written for a patient the caller can see (the policy checks patients,
--    which has its own row level security), so a user cannot plant rows on someone else's patient.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'patient_medications' and policyname = 'own medications'
      and with_check like '%patients%'
  ) then
    raise exception 'FAIL: patient_medications policy does not check patient ownership';
  end if;
  raise notice 'ok: medication writes are tied to a visible patient';
end $$;

select 'verify_005 passed' as result;
