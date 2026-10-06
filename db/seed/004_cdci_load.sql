-- Loads the CDCI brand catalogue produced by scripts/build-cdci-load.mjs.
--
-- Run with psql from the directory holding the generated CSV files (\copy reads
-- paths on the client side):
--   cd db/generated && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f ../seed/004_cdci_load.sql
--
-- Safe to run twice. Brands already present under the same normalized_name, such
-- as the hand-verified seed brands, are kept unchanged: they win over CDCI rows.
-- The CDCI row for such a brand is not inserted, so its composition is skipped too.

begin;

create temp table stg_salts (name text) on commit drop;

create temp table stg_brands (
  cdci_id          text,
  name             text,
  normalized_name  text,
  manufacturer     text,
  dose_form        text
) on commit drop;

create temp table stg_brand_salts (
  cdci_id      text,
  salt_name    text,
  strength_mg  numeric,
  unit         text
) on commit drop;

\copy stg_salts       from 'cdci_salts.csv'       csv header
\copy stg_brands      from 'cdci_brands.csv'      csv header
\copy stg_brand_salts from 'cdci_brand_salts.csv' csv header

-- Salts we have no ceiling for are still useful: duplicate-salt detection works
-- without max_daily_mg, which stays null until someone curates it.
insert into salts (name)
select distinct name from stg_salts
on conflict (name) do nothing;

insert into brands (name, normalized_name, manufacturer, source, confidence, cdci_id, dose_form)
select name, normalized_name, manufacturer, 'cdci', 0.95, cdci_id, dose_form
from stg_brands
on conflict do nothing;

insert into brand_salts (brand_id, salt_id, strength_mg, unit)
select b.id, s.id, sbs.strength_mg, sbs.unit
from stg_brand_salts sbs
join brands b on b.cdci_id = sbs.cdci_id
join salts  s on s.name    = sbs.salt_name
on conflict (brand_id, salt_id) do nothing;

commit;
