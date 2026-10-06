-- Medication intelligence engine schema
-- Run in the Supabase SQL editor.

create extension if not exists pg_trgm;

-- ── Reference data (global, public read) ────────────────────────────────────

create table if not exists salts (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique,
  synonyms      text[] not null default '{}',
  rxcui         text,
  max_daily_mg  numeric,
  created_at    timestamptz not null default now()
);

create table if not exists brands (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  normalized_name  text not null unique,
  manufacturer     text,
  source           text not null check (source in ('seed','llm','user_confirmed')),
  confidence       numeric not null default 1.0 check (confidence >= 0 and confidence <= 1),
  -- An LLM guess must never be stored at full confidence: exact-match lookups
  -- return this value as-is, so it would be trusted by every later user.
  constraint llm_confidence_capped check (source <> 'llm' or confidence <= 0.5),
  verified_at      timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists brands_trgm_idx
  on brands using gin (normalized_name gin_trgm_ops);

create table if not exists brand_salts (
  brand_id     uuid not null references brands(id) on delete cascade,
  salt_id      uuid not null references salts(id) on delete restrict,
  strength_mg  numeric,
  unit         text not null default 'mg',
  primary key (brand_id, salt_id)
);

create table if not exists interaction_rules (
  id                uuid primary key default gen_random_uuid(),
  salt_a_id         uuid not null references salts(id) on delete cascade,
  salt_b_id         uuid not null references salts(id) on delete cascade,
  severity          text not null check (severity in ('major','moderate','minor')),
  mechanism         text not null,
  clinical_advice   text not null,
  separation_hours  numeric,
  source_ref        text not null,
  created_at        timestamptz not null default now(),
  constraint rule_pair_ordered check (salt_a_id < salt_b_id),
  constraint rule_pair_unique unique (salt_a_id, salt_b_id)
);

-- ── Per-user data (RLS) ─────────────────────────────────────────────────────

create table if not exists patient_medications (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users(id) on delete cascade,
  patient_id             uuid not null references patients(id) on delete cascade,
  document_id            uuid references documents(id) on delete set null,

  raw_name               text not null,
  brand_id               uuid references brands(id) on delete set null,
  resolution_source      text not null
                           check (resolution_source in ('seed','llm','user_confirmed','unresolved')),
  resolution_confidence  numeric not null default 0
                           check (resolution_confidence >= 0 and resolution_confidence <= 1),

  dose_text              text,
  frequency_code         text,
  frequency_per_day      int,
  food_relation          text check (food_relation in ('before','after','with')),

  start_date             date not null default current_date,
  duration_days          int,
  end_date               date generated always as (start_date + duration_days) stored,
  status                 text not null default 'active'
                           check (status in ('active','completed','stopped')),
  entry_source           text not null
                           check (entry_source in ('ocr','voice','manual','doctor','pharmacy','abdm')),
  created_at             timestamptz not null default now()
);

create index if not exists pm_patient_active_idx
  on patient_medications (patient_id, status);

-- ── Row Level Security ──────────────────────────────────────────────────────

alter table patient_medications enable row level security;

create policy "own medications" on patient_medications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

alter table salts             enable row level security;
alter table brands            enable row level security;
alter table brand_salts       enable row level security;
alter table interaction_rules enable row level security;

create policy "public read salts"     on salts             for select using (true);
create policy "public read brands"    on brands            for select using (true);
create policy "public read bsalts"    on brand_salts       for select using (true);
create policy "public read rules"     on interaction_rules for select using (true);
