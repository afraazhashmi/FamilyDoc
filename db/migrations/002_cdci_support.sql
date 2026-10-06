-- Support for loading the Common Drug Codes for India (CDCI) brand catalogue.
-- Run after 001_medication_schema.sql. Safe to run twice.

alter table brands add column if not exists cdci_id   text unique;
alter table brands add column if not exists dose_form text;

-- 'cdci' joins the allowed sources: government-curated, below hand-verified 'seed'.
alter table brands drop constraint if exists brands_source_check;
alter table brands add constraint brands_source_check
  check (source in ('seed','cdci','llm','user_confirmed'));

alter table patient_medications drop constraint if exists patient_medications_resolution_source_check;
alter table patient_medications add constraint patient_medications_resolution_source_check
  check (resolution_source in ('seed','cdci','llm','user_confirmed','unresolved'));
