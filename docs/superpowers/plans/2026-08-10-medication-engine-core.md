# Medication Intelligence Engine — Core (M0–M3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and test the pure-function core that turns a list of raw Indian medicine names into duplicate-salt warnings, interaction findings, and a time-gapped daily schedule.

**Architecture:** Four pure modules (`normalize`, `frequency`, `interactions`, `scheduler`) with no database or network access, plus one I/O module (`salt-resolver`) whose dependencies are injected so it can be unit-tested without Supabase or Groq. Reference data lives in four new Postgres tables seeded by SQL. Nothing in this plan touches the UI or API layer — that is the follow-up plan (M4–M5).

**Tech Stack:** Next.js 14, Supabase PostgreSQL (+ `pg_trgm`), Vitest, Groq SDK (mocked in tests).

## Global Constraints

- **Purity:** `normalize.js`, `frequency.js`, `interactions.js`, `scheduler.js` MUST NOT import Supabase, Groq, `fetch`, or read the system clock. All time and data arrive as parameters.
- **Confidence propagation:** a finding's `confidence` is the **minimum** `resolutionConfidence` of the medications that produced it. Never higher.
- **Regimen immutability:** the scheduler writes clock times only. It never alters `doseText`, `frequencyPerDay`, or `foodRelation`.
- **Unresolved exclusion:** medications with `resolutionSource === 'unresolved'` are excluded from duplicate and interaction checks, and reported separately.
- **Severity vocabulary:** exactly `'major' | 'moderate' | 'minor' | 'info'`. No other values.
- **Resolution source vocabulary:** exactly `'seed' | 'cdci' | 'llm' | 'user_confirmed' | 'unresolved'`. (`'cdci'` added by the CDCI loader plan, 2026-10-06.)
- **Trigram thresholds:** `AUTO_ACCEPT = 0.85`, `CANDIDATE_MIN = 0.45`. Defined once in `salt-resolver.js` and exported.
- **Module format:** ES modules (`import`/`export`) in all `src/` files, matching the existing codebase. `next.config.js` stays CommonJS — do not convert it.
- **Commit style:** Conventional Commits (`feat:`, `test:`, `chore:`, `docs:`), matching existing history.

## File Structure

| File | Responsibility |
|---|---|
| `vitest.config.mjs` | Test runner config + `@/` alias |
| `package.json` | Add `vitest` devDependency and `test` scripts |
| `db/migrations/001_medication_schema.sql` | All five tables, indexes, RLS |
| `db/seed/001_salts.sql` | Canonical salts with daily ceilings |
| `db/seed/002_interaction_rules.sql` | ONC High Priority-derived pairs |
| `db/seed/003_brands.sql` | Indian brands + compositions |
| `docs/spikes/abdm-drug-registry.md` | Spike findings and decision |
| `src/lib/meds/normalize.js` (+ `.test.js`) | Raw string → `{normalized, base, strength, unit}` |
| `src/lib/meds/frequency.js` (+ `.test.js`) | `'1-0-1'`/`'BD'` → `{perDay, slots, asNeeded}` |
| `src/lib/meds/interactions.js` (+ `.test.js`) | `(meds, rules)` → `findings[]` |
| `src/lib/meds/scheduler.js` (+ `.test.js`) | `(meds, rules, prefs)` → `{doses, asNeeded, conflicts}` |
| `src/lib/meds/salt-resolver.js` (+ `.test.js`) | Raw name → resolution, via injected deps |

---

### Task 1: Test infrastructure

**Files:**
- Create: `vitest.config.mjs`
- Modify: `package.json`
- Test: `src/lib/meds/smoke.test.js` (deleted at end of task)

**Interfaces:**
- Consumes: nothing
- Produces: `npm test` runs Vitest; `@/` resolves to `src/`

- [ ] **Step 1: Install Vitest**

```bash
npm install --save-dev vitest@^2.1.0
```

- [ ] **Step 2: Create the config**

Create `vitest.config.mjs`:

```js
import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.js'],
  },
})
```

The `.mjs` extension is deliberate: it lets the config use ESM without adding `"type": "module"` to `package.json`, which would break the CommonJS `next.config.js`.

- [ ] **Step 3: Add test scripts**

In `package.json`, add to `"scripts"`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 4: Write a smoke test**

Create `src/lib/meds/smoke.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { cn } from '@/lib/utils'

describe('test harness', () => {
  it('resolves the @/ alias', () => {
    expect(cn('a', false, 'b')).toBe('a b')
  })
})
```

- [ ] **Step 5: Run it**

Run: `npm test`
Expected: PASS, 1 test. If the alias fails, the error is `Cannot find module '@/lib/utils'`.

- [ ] **Step 6: Delete the smoke test and commit**

```bash
rm src/lib/meds/smoke.test.js
git add package.json package-lock.json vitest.config.mjs
git commit -m "chore: add vitest test infrastructure"
```

---

### Task 2: ABDM Drug Registry spike

**Files:**
- Create: `docs/spikes/abdm-drug-registry.md`

**Interfaces:**
- Consumes: nothing
- Produces: a documented GO/NO-GO decision that determines how Task 5 sources brand data

This task is research, not code. **Timebox it to four hours.** The goal is a decision, not an integration.

- [ ] **Step 1: Investigate**

Answer these five questions, recording evidence (URLs, screenshots, `curl` output) for each:

1. Does the ABDM National Drug Registry (launched 2026-06-29) expose a public HTTP API?
2. If yes, does it require ABDM sandbox credentials, an HFR/HPR identity, or neither?
3. Can it return **composition** (active salts + strengths) for a **brand name** query?
4. What is the rate limit, and are terms of use compatible with a student project?
5. Is there a bulk download instead of per-query lookup?

Start at `https://sandbox.abdm.gov.in/` and the ABDM developer documentation. Also check whether CDSCO publishes machine-readable FDC approval lists.

- [ ] **Step 2: Record the decision**

Create `docs/spikes/abdm-drug-registry.md`:

```markdown
# Spike: ABDM National Drug Registry

**Date:** <YYYY-MM-DD>
**Timebox:** 4 hours
**Question:** Can the ABDM Drug Registry replace a hand-curated brand→salt table?

## Findings

| Question | Answer | Evidence |
|---|---|---|
| Public HTTP API? | | |
| Credentials required? | | |
| Brand → composition lookup? | | |
| Rate limit / terms? | | |
| Bulk download available? | | |

## Decision

**GO** — registry becomes the primary resolution source; Task 5 seeds only ~40 brands
for offline test fixtures, and a follow-up task adds a registry client.

**NO-GO** — Task 5 proceeds with the full manual seed of ~300 brands.

**Chosen:** <GO | NO-GO>

## Rationale

<2-3 sentences>
```

Fill in every cell. An empty cell is an unfinished spike.

- [ ] **Step 3: Commit**

```bash
git add docs/spikes/abdm-drug-registry.md
git commit -m "docs: ABDM drug registry spike findings and decision"
```

**STOP HERE and report the decision before starting Task 5.** Tasks 3, 4, 6 and 7 do not depend on it and can proceed.

---

### Task 3: Database schema

**Files:**
- Create: `db/migrations/001_medication_schema.sql`

**Interfaces:**
- Consumes: existing `patients` and `documents` tables
- Produces: tables `salts`, `brands`, `brand_salts`, `interaction_rules`, `patient_medications`

- [ ] **Step 1: Write the migration**

Create `db/migrations/001_medication_schema.sql`:

```sql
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
```

Reference tables have SELECT-only policies, so writes require the service-role key. That is intentional — only the server caches LLM-resolved brands.

- [ ] **Step 2: Apply it**

Paste the file into the Supabase SQL editor and run it.

- [ ] **Step 3: Verify**

Run in the SQL editor:

```sql
select table_name from information_schema.tables
where table_schema = 'public'
  and table_name in ('salts','brands','brand_salts','interaction_rules','patient_medications')
order by table_name;
```

Expected: 5 rows.

Then verify the generated column and the pair constraint:

```sql
select column_name, is_generated from information_schema.columns
where table_name = 'patient_medications' and column_name = 'end_date';
```

Expected: `end_date | ALWAYS`.

- [ ] **Step 4: Commit**

```bash
git add db/migrations/001_medication_schema.sql
git commit -m "feat: medication engine database schema"
```

---

### Task 4: Seed salts and interaction rules

**Files:**
- Create: `db/seed/001_salts.sql`
- Create: `db/seed/002_interaction_rules.sql`

**Interfaces:**
- Consumes: Task 3's tables
- Produces: `salts` rows with `max_daily_mg`; `interaction_rules` rows with `separation_hours`

- [ ] **Step 1: Seed salts**

Create `db/seed/001_salts.sql`:

```sql
insert into salts (name, synonyms, max_daily_mg) values
  ('paracetamol',    '{acetaminophen,apap}', 3000),
  ('ibuprofen',      '{}',                   2400),
  ('diclofenac',     '{}',                    150),
  ('aceclofenac',    '{}',                    200),
  ('naproxen',       '{}',                   1000),
  ('aspirin',        '{acetylsalicylic acid}', 4000),
  ('serratiopeptidase','{serratiopeptidase}',   30),
  ('tramadol',       '{}',                    400),
  ('amoxicillin',    '{}',                   3000),
  ('clavulanic acid','{}',                    600),
  ('azithromycin',   '{}',                    500),
  ('ciprofloxacin',  '{}',                   1500),
  ('levofloxacin',   '{}',                    750),
  ('metronidazole',  '{}',                   2000),
  ('omeprazole',     '{}',                     40),
  ('pantoprazole',   '{}',                     80),
  ('ranitidine',     '{}',                    300),
  ('domperidone',    '{}',                     30),
  ('ondansetron',    '{}',                     24),
  ('cetirizine',     '{}',                     10),
  ('levocetirizine', '{}',                      5),
  ('montelukast',    '{}',                     10),
  ('warfarin',       '{}',                     10),
  ('clopidogrel',    '{}',                     75),
  ('metformin',      '{}',                   2000),
  ('glimepiride',    '{}',                      8),
  ('atorvastatin',   '{}',                     80),
  ('amlodipine',     '{}',                     10),
  ('telmisartan',    '{}',                     80),
  ('losartan',       '{}',                    100),
  ('metoprolol',     '{}',                    400),
  ('levothyroxine',  '{thyroxine,t4}',        0.3),
  ('calcium carbonate','{calcium}',           2500),
  ('ferrous sulphate','{iron,ferrous sulfate}', 200),
  ('vitamin d3',     '{cholecalciferol}',   0.125),
  ('prednisolone',   '{}',                     60),
  ('alprazolam',     '{}',                      4),
  ('diazepam',       '{}',                     40),
  ('methotrexate',   '{}',                     25)
on conflict (name) do nothing;
```

`paracetamol` uses the conservative 3000 mg/day ceiling rather than 4000 mg. For a consumer-facing warning, erring toward earlier warning is the correct bias.

- [ ] **Step 2: Seed interaction rules**

Create `db/seed/002_interaction_rules.sql`. The `least`/`greatest` calls satisfy the `salt_a_id < salt_b_id` constraint regardless of the order salts were inserted:

```sql
with pair as (
  select
    a.id as a_id, b.id as b_id, r.severity, r.mechanism, r.advice, r.sep_hours, r.src
  from (values
    ('warfarin','ibuprofen','major',
     'NSAIDs increase bleeding risk and displace warfarin from plasma protein binding.',
     'Bleeding risk is raised. Discuss an alternative pain reliever with your doctor.',
     null, 'ONC High Priority'),
    ('warfarin','aspirin','major',
     'Additive antiplatelet and anticoagulant effect.',
     'Combined bleeding risk is significant. Discuss with your doctor.',
     null, 'ONC High Priority'),
    ('warfarin','diclofenac','major',
     'NSAIDs increase bleeding risk with anticoagulants.',
     'Bleeding risk is raised. Discuss with your doctor.',
     null, 'ONC High Priority'),
    ('warfarin','metronidazole','major',
     'Metronidazole inhibits warfarin metabolism, raising INR.',
     'This combination can raise bleeding risk. Discuss INR monitoring with your doctor.',
     null, 'ONC High Priority'),
    ('clopidogrel','omeprazole','moderate',
     'Omeprazole inhibits CYP2C19, reducing clopidogrel activation.',
     'Clopidogrel may be less effective. Discuss an alternative acid reducer with your doctor.',
     null, 'ONC High Priority'),
    ('methotrexate','ibuprofen','major',
     'NSAIDs reduce methotrexate clearance, increasing toxicity.',
     'This raises methotrexate toxicity risk. Discuss with your doctor.',
     null, 'ONC High Priority'),
    ('methotrexate','aspirin','major',
     'Salicylates reduce methotrexate clearance.',
     'This raises methotrexate toxicity risk. Discuss with your doctor.',
     null, 'ONC High Priority'),
    ('alprazolam','tramadol','major',
     'Additive central nervous system and respiratory depression.',
     'Combined sedation risk. Discuss with your doctor before taking together.',
     null, 'ONC High Priority'),
    ('diazepam','tramadol','major',
     'Additive central nervous system and respiratory depression.',
     'Combined sedation risk. Discuss with your doctor before taking together.',
     null, 'ONC High Priority'),
    ('ciprofloxacin','tramadol','moderate',
     'Both lower the seizure threshold.',
     'Slightly raised seizure risk. Mention to your doctor if you have a seizure history.',
     null, 'ONC High Priority'),
    ('levothyroxine','calcium carbonate','moderate',
     'Calcium binds levothyroxine in the gut and reduces its absorption.',
     'Separate these doses by at least 4 hours.',
     4, 'Product labelling'),
    ('levothyroxine','ferrous sulphate','moderate',
     'Iron binds levothyroxine in the gut and reduces its absorption.',
     'Separate these doses by at least 4 hours.',
     4, 'Product labelling'),
    ('levothyroxine','pantoprazole','minor',
     'Reduced gastric acid lowers levothyroxine absorption.',
     'Take levothyroxine on an empty stomach, well before other medicines.',
     4, 'Product labelling'),
    ('ciprofloxacin','calcium carbonate','moderate',
     'Calcium chelates fluoroquinolones and markedly reduces absorption.',
     'Separate these doses by at least 2 hours.',
     2, 'Product labelling'),
    ('ciprofloxacin','ferrous sulphate','moderate',
     'Iron chelates fluoroquinolones and markedly reduces absorption.',
     'Separate these doses by at least 2 hours.',
     2, 'Product labelling'),
    ('levofloxacin','calcium carbonate','moderate',
     'Calcium chelates fluoroquinolones and reduces absorption.',
     'Separate these doses by at least 2 hours.',
     2, 'Product labelling'),
    ('prednisolone','ibuprofen','moderate',
     'Corticosteroid plus NSAID raises gastrointestinal ulceration risk.',
     'Raised stomach ulcer risk. Discuss stomach protection with your doctor.',
     null, 'ONC High Priority'),
    ('prednisolone','diclofenac','moderate',
     'Corticosteroid plus NSAID raises gastrointestinal ulceration risk.',
     'Raised stomach ulcer risk. Discuss stomach protection with your doctor.',
     null, 'ONC High Priority')
  ) as r(salt_a, salt_b, severity, mechanism, advice, sep_hours, src)
  join salts a on a.name = r.salt_a
  join salts b on b.name = r.salt_b
)
insert into interaction_rules
  (salt_a_id, salt_b_id, severity, mechanism, clinical_advice, separation_hours, source_ref)
select
  least(a_id, b_id), greatest(a_id, b_id), severity, mechanism, advice, sep_hours, src
from pair
on conflict on constraint rule_pair_unique do nothing;
```

- [ ] **Step 3: Apply and verify**

Run both files in the Supabase SQL editor, then:

```sql
select (select count(*) from salts) as salts,
       (select count(*) from interaction_rules) as rules,
       (select count(*) from interaction_rules where separation_hours is not null) as timed;
```

Expected: `salts = 39`, `rules = 18`, `timed = 6`.

- [ ] **Step 4: Commit**

```bash
git add db/seed/001_salts.sql db/seed/002_interaction_rules.sql
git commit -m "feat: seed salts and interaction rules"
```

---

### Task 5: Seed brands

**Files:**
- Create: `db/seed/003_brands.sql`

**Interfaces:**
- Consumes: Task 3's tables, Task 4's `salts` rows, Task 2's decision
- Produces: `brands` + `brand_salts` rows

**Blocked by Task 2.** If the spike returned **GO**, seed only the ~40 brands below (they serve as offline test fixtures) and open a follow-up issue for the registry client. If **NO-GO**, extend the same file to ~300 brands using the identical pattern.

- [ ] **Step 1: Write the seed**

Create `db/seed/003_brands.sql`. `normalized_name` values must match exactly what `normalize.js` (Task 6) produces — lowercase, punctuation stripped, form words removed, strength as a bare number:

```sql
-- Brands
insert into brands (name, normalized_name, manufacturer, source, confidence) values
  ('Dolo 650',        'dolo 650',       'Micro Labs',    'seed', 1.0),
  ('Calpol 650',      'calpol 650',     'GSK',           'seed', 1.0),
  ('Crocin Advance',  'crocin advance', 'GSK',           'seed', 1.0),
  ('Combiflam',       'combiflam',      'Sanofi',        'seed', 1.0),
  ('Brufen 400',      'brufen 400',     'Abbott',        'seed', 1.0),
  ('Zerodol SP',      'zerodol sp',     'Ipca',          'seed', 1.0),
  ('Zerodol P',       'zerodol p',      'Ipca',          'seed', 1.0),
  ('Voveran 50',      'voveran 50',     'Novartis',      'seed', 1.0),
  ('Naprosyn 500',    'naprosyn 500',   'Sun Pharma',    'seed', 1.0),
  ('Ecosprin 75',     'ecosprin 75',    'USV',           'seed', 1.0),
  ('Ultracet',        'ultracet',       'Janssen',       'seed', 1.0),
  ('Augmentin 625',   'augmentin 625',  'GSK',           'seed', 1.0),
  ('Mox 500',         'mox 500',        'Ranbaxy',       'seed', 1.0),
  ('Azithral 500',    'azithral 500',   'Alembic',       'seed', 1.0),
  ('Cifran 500',      'cifran 500',     'Ranbaxy',       'seed', 1.0),
  ('Levoflox 500',    'levoflox 500',   'Cipla',         'seed', 1.0),
  ('Flagyl 400',      'flagyl 400',     'Abbott',        'seed', 1.0),
  ('Omez 20',         'omez 20',        'Dr Reddys',     'seed', 1.0),
  ('Pan 40',          'pan 40',         'Alkem',         'seed', 1.0),
  ('Pantocid 40',     'pantocid 40',    'Sun Pharma',    'seed', 1.0),
  ('Rantac 150',      'rantac 150',     'JB Chemicals',  'seed', 1.0),
  ('Domstal 10',      'domstal 10',     'Torrent',       'seed', 1.0),
  ('Emeset 4',        'emeset 4',       'Cipla',         'seed', 1.0),
  ('Cetzine 10',      'cetzine 10',     'GSK',           'seed', 1.0),
  ('Levocet 5',       'levocet 5',      'Cipla',         'seed', 1.0),
  ('Montair LC',      'montair lc',     'Cipla',         'seed', 1.0),
  ('Warf 5',          'warf 5',         'Cipla',         'seed', 1.0),
  ('Clopilet 75',     'clopilet 75',    'Sun Pharma',    'seed', 1.0),
  ('Glycomet 500',    'glycomet 500',   'USV',           'seed', 1.0),
  ('Amaryl 2',        'amaryl 2',       'Sanofi',        'seed', 1.0),
  ('Atorva 10',       'atorva 10',      'Zydus',         'seed', 1.0),
  ('Amlong 5',        'amlong 5',       'Micro Labs',    'seed', 1.0),
  ('Telma 40',        'telma 40',       'Glenmark',      'seed', 1.0),
  ('Losar 50',        'losar 50',       'Unichem',       'seed', 1.0),
  ('Metolar 25',      'metolar 25',     'Cipla',         'seed', 1.0),
  ('Thyronorm 50',    'thyronorm 50',   'Abbott',        'seed', 1.0),
  ('Shelcal 500',     'shelcal 500',    'Torrent',       'seed', 1.0),
  ('Livogen',         'livogen',        'Merck',         'seed', 1.0),
  ('Wysolone 10',     'wysolone 10',    'Wyeth',         'seed', 1.0),
  ('Alprax 0.5',      'alprax 0.5',     'Torrent',       'seed', 1.0)
on conflict (normalized_name) do nothing;

-- Compositions
with c(brand, salt, mg) as (values
  ('dolo 650','paracetamol',650),
  ('calpol 650','paracetamol',650),
  ('crocin advance','paracetamol',500),
  ('combiflam','ibuprofen',400),
  ('combiflam','paracetamol',325),
  ('brufen 400','ibuprofen',400),
  ('zerodol sp','aceclofenac',100),
  ('zerodol sp','paracetamol',325),
  ('zerodol sp','serratiopeptidase',15),
  ('zerodol p','aceclofenac',100),
  ('zerodol p','paracetamol',325),
  ('voveran 50','diclofenac',50),
  ('naprosyn 500','naproxen',500),
  ('ecosprin 75','aspirin',75),
  ('ultracet','tramadol',37.5),
  ('ultracet','paracetamol',325),
  ('augmentin 625','amoxicillin',500),
  ('augmentin 625','clavulanic acid',125),
  ('mox 500','amoxicillin',500),
  ('azithral 500','azithromycin',500),
  ('cifran 500','ciprofloxacin',500),
  ('levoflox 500','levofloxacin',500),
  ('flagyl 400','metronidazole',400),
  ('omez 20','omeprazole',20),
  ('pan 40','pantoprazole',40),
  ('pantocid 40','pantoprazole',40),
  ('rantac 150','ranitidine',150),
  ('domstal 10','domperidone',10),
  ('emeset 4','ondansetron',4),
  ('cetzine 10','cetirizine',10),
  ('levocet 5','levocetirizine',5),
  ('montair lc','montelukast',10),
  ('montair lc','levocetirizine',5),
  ('warf 5','warfarin',5),
  ('clopilet 75','clopidogrel',75),
  ('glycomet 500','metformin',500),
  ('amaryl 2','glimepiride',2),
  ('atorva 10','atorvastatin',10),
  ('amlong 5','amlodipine',5),
  ('telma 40','telmisartan',40),
  ('losar 50','losartan',50),
  ('metolar 25','metoprolol',25),
  ('thyronorm 50','levothyroxine',0.05),
  ('shelcal 500','calcium carbonate',500),
  ('shelcal 500','vitamin d3',0.0025),
  ('livogen','ferrous sulphate',152),
  ('wysolone 10','prednisolone',10),
  ('alprax 0.5','alprazolam',0.5)
)
insert into brand_salts (brand_id, salt_id, strength_mg, unit)
select b.id, s.id, c.mg, 'mg'
from c
join brands b on b.normalized_name = c.brand
join salts  s on s.name            = c.salt
on conflict (brand_id, salt_id) do nothing;
```

Note `combiflam` and `zerodol sp` — multi-salt FDCs are what make duplicate detection non-trivial, so they must be in the fixture set.

- [ ] **Step 2: Apply and verify**

```sql
select (select count(*) from brands) as brands,
       (select count(*) from brand_salts) as compositions,
       (select count(*) from brands b
          where not exists (select 1 from brand_salts bs where bs.brand_id = b.id)) as orphans;
```

Expected: `brands = 40`, `compositions = 48`, `orphans = 0`.

An orphan count above zero means a `salts.name` in the composition block did not match Task 4 — fix the name, do not add a new salt.

- [ ] **Step 3: Commit**

```bash
git add db/seed/003_brands.sql
git commit -m "feat: seed Indian brand compositions"
```

---

### Task 6: `normalize.js`

**Files:**
- Create: `src/lib/meds/normalize.js`
- Test: `src/lib/meds/normalize.test.js`

**Interfaces:**
- Consumes: nothing
- Produces: `normalizeBrandName(raw) → { normalized: string, base: string, strength: number|null, unit: string|null }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/normalize.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { normalizeBrandName } from './normalize'

describe('normalizeBrandName', () => {
  it('lowercases and strips punctuation', () => {
    expect(normalizeBrandName('Dolo-650').normalized).toBe('dolo 650')
  })

  it('strips form words', () => {
    expect(normalizeBrandName('Tab. Dolo 650').normalized).toBe('dolo 650')
    expect(normalizeBrandName('Cap Mox 500').normalized).toBe('mox 500')
    expect(normalizeBrandName('Syp Crocin').normalized).toBe('crocin')
  })

  it('collapses whitespace', () => {
    expect(normalizeBrandName('  Dolo   650  ').normalized).toBe('dolo 650')
  })

  it('normalizes a unit suffix to a bare number', () => {
    expect(normalizeBrandName('Dolo 650mg').normalized).toBe('dolo 650')
    expect(normalizeBrandName('Dolo650').normalized).toBe('dolo 650')
  })

  it('extracts strength and unit', () => {
    const r = normalizeBrandName('Dolo 650mg')
    expect(r.strength).toBe(650)
    expect(r.unit).toBe('mg')
    expect(r.base).toBe('dolo')
  })

  it('defaults unit to null when absent', () => {
    expect(normalizeBrandName('Dolo 650').unit).toBeNull()
  })

  it('handles a non-trailing strength', () => {
    const r = normalizeBrandName('Augmentin 625 Duo')
    expect(r.normalized).toBe('augmentin 625 duo')
    expect(r.base).toBe('augmentin duo')
    expect(r.strength).toBe(625)
  })

  it('handles brands with no strength', () => {
    const r = normalizeBrandName('Zerodol-SP')
    expect(r.normalized).toBe('zerodol sp')
    expect(r.base).toBe('zerodol sp')
    expect(r.strength).toBeNull()
  })

  it('preserves decimal strengths', () => {
    expect(normalizeBrandName('Alprax 0.5').strength).toBe(0.5)
    expect(normalizeBrandName('Alprax 0.5').normalized).toBe('alprax 0.5')
  })

  it('returns empty output for empty or nullish input', () => {
    for (const input of ['', '   ', null, undefined]) {
      const r = normalizeBrandName(input)
      expect(r.normalized).toBe('')
      expect(r.base).toBe('')
      expect(r.strength).toBeNull()
    }
  })

  it('does not strip a form word that is part of a brand name', () => {
    expect(normalizeBrandName('Tablet Taxim').normalized).toBe('taxim')
    expect(normalizeBrandName('Capex').normalized).toBe('capex')
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- normalize`
Expected: FAIL — `Failed to load url ./normalize`

- [ ] **Step 3: Implement**

Create `src/lib/meds/normalize.js`:

```js
/**
 * Normalises a raw medicine string into a stable match key plus extracted metadata.
 *
 * The `normalized` field is what gets matched against `brands.normalized_name`,
 * so seed data and this function must agree exactly.
 */

const FORM_WORDS = new Set([
  'tab', 'tabs', 'tablet', 'tablets',
  'cap', 'caps', 'capsule', 'capsules',
  'syp', 'syr', 'syrup',
  'inj', 'injection',
  'susp', 'suspension',
  'oint', 'ointment',
  'drop', 'drops',
  'cream', 'gel', 'lotion',
])

const UNITS = ['mcg', 'mg', 'ml', 'g']

// '650mg' → ['650', 'mg'];  '650' → ['650', null]
const NUMBER_TOKEN = new RegExp(`^(\\d+(?:\\.\\d+)?)(${UNITS.join('|')})?$`)

/**
 * Inserts a space between a letter and a following digit: 'Dolo650' → 'Dolo 650'.
 *
 * Deliberately one-directional. Splitting digit→letter would break '650mg' into
 * '650 mg', losing the unit and leaking 'mg' into the match key.
 */
function splitLetterDigit(text) {
  return text.replace(/([a-z])(\d)/g, '$1 $2')
}

export function normalizeBrandName(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { normalized: '', base: '', strength: null, unit: null }
  }

  // Keep digits, letters, spaces and decimal points; everything else becomes a space.
  let text = raw
    .toLowerCase()
    .replace(/[^a-z0-9. ]+/g, ' ')
    // A dot is only meaningful between digits ('0.5'); elsewhere it is punctuation ('Tab.').
    .replace(/\.(?!\d)/g, ' ')
    .replace(/(?<!\d)\./g, ' ')

  text = splitLetterDigit(text)

  const tokens = text.split(/\s+/).filter(Boolean)

  const normalizedTokens = []
  let strength = null
  let unit = null
  const baseTokens = []

  for (const token of tokens) {
    if (FORM_WORDS.has(token)) continue

    const match = token.match(NUMBER_TOKEN)
    if (match) {
      // The first numeric token is the strength; later ones stay as plain tokens.
      if (strength === null) {
        strength = parseFloat(match[1])
        unit = match[2] ?? null
      }
      normalizedTokens.push(match[1])
      continue
    }

    normalizedTokens.push(token)
    baseTokens.push(token)
  }

  return {
    normalized: normalizedTokens.join(' '),
    base: baseTokens.join(' '),
    strength,
    unit,
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- normalize`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/normalize.js src/lib/meds/normalize.test.js
git commit -m "feat: brand name normalisation with strength extraction"
```

---

### Task 7: `frequency.js`

**Files:**
- Create: `src/lib/meds/frequency.js`
- Test: `src/lib/meds/frequency.test.js`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `SLOT_NAMES = ['morning','afternoon','evening','night']`
  - `parseFrequency(raw) → { code, perDay, slots, asNeeded, parsed }`
  - `slots` is an array of `SLOT_NAMES` values; `perDay === slots.length` whenever `parsed` is true and `asNeeded` is false.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/frequency.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { parseFrequency } from './frequency'

describe('parseFrequency', () => {
  it('parses standard Latin abbreviations', () => {
    expect(parseFrequency('OD').perDay).toBe(1)
    expect(parseFrequency('BD').perDay).toBe(2)
    expect(parseFrequency('bid').perDay).toBe(2)
    expect(parseFrequency('TDS').perDay).toBe(3)
    expect(parseFrequency('tid').perDay).toBe(3)
    expect(parseFrequency('QID').perDay).toBe(4)
  })

  it('assigns conventional slots to abbreviations', () => {
    expect(parseFrequency('OD').slots).toEqual(['morning'])
    expect(parseFrequency('BD').slots).toEqual(['morning', 'night'])
    expect(parseFrequency('TDS').slots).toEqual(['morning', 'afternoon', 'night'])
    expect(parseFrequency('QID').slots)
      .toEqual(['morning', 'afternoon', 'evening', 'night'])
  })

  it('parses three-part positional notation as morning-afternoon-night', () => {
    expect(parseFrequency('1-0-1').slots).toEqual(['morning', 'night'])
    expect(parseFrequency('1-1-1').slots).toEqual(['morning', 'afternoon', 'night'])
    expect(parseFrequency('0-0-1').slots).toEqual(['night'])
    expect(parseFrequency('1-0-0').perDay).toBe(1)
  })

  it('parses four-part positional notation', () => {
    expect(parseFrequency('1-1-1-1').slots)
      .toEqual(['morning', 'afternoon', 'evening', 'night'])
    expect(parseFrequency('1-0-0-1').slots).toEqual(['morning', 'night'])
  })

  it('tolerates spaces around positional separators', () => {
    expect(parseFrequency('1 - 0 - 1').slots).toEqual(['morning', 'night'])
  })

  it('treats SOS and PRN as as-needed and never schedules them', () => {
    for (const code of ['SOS', 'sos', 'PRN', 'as needed']) {
      const r = parseFrequency(code)
      expect(r.asNeeded).toBe(true)
      expect(r.perDay).toBe(0)
      expect(r.slots).toEqual([])
    }
  })

  it('maps HS to a single night dose', () => {
    const r = parseFrequency('HS')
    expect(r.perDay).toBe(1)
    expect(r.slots).toEqual(['night'])
  })

  it('parses natural language frequencies', () => {
    expect(parseFrequency('once daily').perDay).toBe(1)
    expect(parseFrequency('twice daily').perDay).toBe(2)
    expect(parseFrequency('three times a day').perDay).toBe(3)
  })

  it('flags unparseable input rather than throwing', () => {
    for (const input of ['whenever', '', null, undefined, '9-9-9-9-9']) {
      const r = parseFrequency(input)
      expect(r.parsed).toBe(false)
      expect(r.perDay).toBeNull()
      expect(r.slots).toEqual([])
    }
  })

  it('preserves the original code verbatim', () => {
    expect(parseFrequency('1-0-1').code).toBe('1-0-1')
    expect(parseFrequency('  BD ').code).toBe('BD')
  })

  it('keeps perDay equal to slot count for every parsed non-PRN input', () => {
    for (const input of ['OD','BD','TDS','QID','1-0-1','1-1-1','0-0-1','1-0-0-1','HS']) {
      const r = parseFrequency(input)
      expect(r.perDay).toBe(r.slots.length)
    }
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- frequency`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/meds/frequency.js`:

```js
/**
 * Parses prescription frequency notation into a slot plan.
 *
 * Indian prescriptions use positional notation ('1-0-1') alongside Latin
 * abbreviations (BD, TDS). Three-part positional notation is
 * morning-afternoon-night; four-part adds an evening slot.
 */

export const SLOT_NAMES = ['morning', 'afternoon', 'evening', 'night']

// Conventional slot assignment by dose count.
const SLOTS_BY_COUNT = {
  1: ['morning'],
  2: ['morning', 'night'],
  3: ['morning', 'afternoon', 'night'],
  4: ['morning', 'afternoon', 'evening', 'night'],
}

const POSITIONAL_SLOTS = {
  3: ['morning', 'afternoon', 'night'],
  4: ['morning', 'afternoon', 'evening', 'night'],
}

const ABBREVIATIONS = {
  od: 1, qd: 1, 'once daily': 1, 'once a day': 1,
  bd: 2, bid: 2, 'twice daily': 2, 'twice a day': 2,
  tds: 3, tid: 3, 'thrice daily': 3, 'three times a day': 3, 'three times daily': 3,
  qid: 4, qds: 4, 'four times a day': 4, 'four times daily': 4,
}

const AS_NEEDED = new Set(['sos', 'prn', 'as needed', 'when required'])

function unparsed(code) {
  return { code, perDay: null, slots: [], asNeeded: false, parsed: false }
}

export function parseFrequency(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return unparsed(raw ?? null)

  const code = raw.trim()
  const key = code.toLowerCase().replace(/\s+/g, ' ')

  if (AS_NEEDED.has(key)) {
    return { code, perDay: 0, slots: [], asNeeded: true, parsed: true }
  }

  if (key === 'hs' || key === 'at bedtime') {
    return { code, perDay: 1, slots: ['night'], asNeeded: false, parsed: true }
  }

  if (key in ABBREVIATIONS) {
    const perDay = ABBREVIATIONS[key]
    return { code, perDay, slots: SLOTS_BY_COUNT[perDay], asNeeded: false, parsed: true }
  }

  // Positional: '1-0-1', '1 - 0 - 1', '1-1-1-1'
  const positional = key.replace(/\s+/g, '')
  if (/^\d+(-\d+)+$/.test(positional)) {
    const parts = positional.split('-').map(Number)
    const layout = POSITIONAL_SLOTS[parts.length]
    if (!layout) return unparsed(code)

    const slots = []
    parts.forEach((count, i) => {
      // A count above 1 in one position still means one dose at that time of day.
      if (count > 0) slots.push(layout[i])
    })
    if (slots.length === 0) return unparsed(code)

    return { code, perDay: slots.length, slots, asNeeded: false, parsed: true }
  }

  return unparsed(code)
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- frequency`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/frequency.js src/lib/meds/frequency.test.js
git commit -m "feat: prescription frequency parser"
```

---

### Task 8: `interactions.js` — duplicate salt detection

**Files:**
- Create: `src/lib/meds/interactions.js`
- Test: `src/lib/meds/interactions.test.js`

**Interfaces:**
- Consumes: nothing
- Produces: `checkInteractions(meds, rules) → findings[]`

Input shapes, used by every later task:

```js
// med
{
  id: string,
  rawName: string,
  resolutionSource: 'seed'|'llm'|'user_confirmed'|'unresolved',
  resolutionConfidence: number,        // 0..1
  frequencyPerDay: number|null,
  salts: [{ saltId: string, name: string, strengthMg: number|null, maxDailyMg: number|null }]
}

// rule
{
  saltAId: string, saltBId: string,    // canonically ordered, saltAId < saltBId
  severity: 'major'|'moderate'|'minor',
  mechanism: string, clinicalAdvice: string,
  separationHours: number|null, sourceRef: string
}

// finding
{
  type: 'duplicate_salt'|'interaction'|'unverified_input',
  severity: 'major'|'moderate'|'minor'|'info',
  salts: string[], medications: string[],
  mechanism: string, advice: string, sourceRef: string,
  confidence: number,
  details: object|null
}
```

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/interactions.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { checkInteractions } from './interactions'

const paracetamol = { saltId: 's-para', name: 'paracetamol', maxDailyMg: 3000 }
const ibuprofen   = { saltId: 's-ibu',  name: 'ibuprofen',   maxDailyMg: 2400 }

function med(over = {}) {
  return {
    id: 'm1',
    rawName: 'Dolo 650',
    resolutionSource: 'seed',
    resolutionConfidence: 1,
    frequencyPerDay: 2,
    salts: [{ ...paracetamol, strengthMg: 650 }],
    ...over,
  }
}

describe('duplicate salt detection', () => {
  it('finds nothing for a single medicine', () => {
    expect(checkInteractions([med()], [])).toEqual([])
  })

  it('finds nothing when salts are distinct', () => {
    const meds = [
      med(),
      med({ id: 'm2', rawName: 'Brufen 400', salts: [{ ...ibuprofen, strengthMg: 400 }] }),
    ]
    expect(checkInteractions(meds, [])).toEqual([])
  })

  it('detects the same salt delivered by two brands', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650', frequencyPerDay: 2 }),
      med({
        id: 'm2', rawName: 'Combiflam', frequencyPerDay: 2,
        salts: [{ ...ibuprofen, strengthMg: 400 }, { ...paracetamol, strengthMg: 325 }],
      }),
    ]
    const findings = checkInteractions(meds, [])
    expect(findings).toHaveLength(1)
    expect(findings[0].type).toBe('duplicate_salt')
    expect(findings[0].salts).toEqual(['paracetamol'])
    expect(findings[0].medications).toEqual(['Dolo 650', 'Combiflam'])
  })

  it('sums daily exposure across brands', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650', frequencyPerDay: 2 }),      // 1300
      med({
        id: 'm2', rawName: 'Combiflam', frequencyPerDay: 2,            //  650
        salts: [{ ...paracetamol, strengthMg: 325 }],
      }),
    ]
    const [finding] = checkInteractions(meds, [])
    expect(finding.details.totalDailyMg).toBe(1950)
    expect(finding.details.maxDailyMg).toBe(3000)
    expect(finding.severity).toBe('moderate')
  })

  it('escalates to major when the daily ceiling is exceeded', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650', frequencyPerDay: 4 }),      // 2600
      med({ id: 'm2', rawName: 'Calpol 650', frequencyPerDay: 2 }),    // 1300
    ]
    const [finding] = checkInteractions(meds, [])
    expect(finding.details.totalDailyMg).toBe(3900)
    expect(finding.severity).toBe('major')
  })

  it('stays moderate when exposure cannot be computed', () => {
    const meds = [
      med({ id: 'm1', frequencyPerDay: null }),
      med({ id: 'm2', rawName: 'Calpol 650' }),
    ]
    const [finding] = checkInteractions(meds, [])
    expect(finding.details.totalDailyMg).toBeNull()
    expect(finding.severity).toBe('moderate')
  })

  it('excludes unresolved medicines from duplicate checks', () => {
    const meds = [
      med(),
      med({
        id: 'm2', rawName: 'Scribble', resolutionSource: 'unresolved',
        resolutionConfidence: 0, salts: [],
      }),
    ]
    const duplicates = checkInteractions(meds, []).filter(f => f.type === 'duplicate_salt')
    expect(duplicates).toEqual([])
  })

  it('does not flag a single FDC containing two different salts', () => {
    const meds = [med({
      rawName: 'Combiflam',
      salts: [{ ...ibuprofen, strengthMg: 400 }, { ...paracetamol, strengthMg: 325 }],
    })]
    expect(checkInteractions(meds, [])).toEqual([])
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- interactions`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement duplicate detection**

Create `src/lib/meds/interactions.js`:

```js
/**
 * Pure interaction engine.
 *
 * Takes a patient's active medications plus the interaction rule table and
 * returns findings. No database, no network, no clock.
 */

const SEVERITY_RANK = { major: 0, moderate: 1, minor: 2, info: 3 }

/** Medicines whose composition we actually know. */
function resolvedMeds(meds) {
  return meds.filter(m => m.resolutionSource !== 'unresolved' && m.salts?.length > 0)
}

/** A finding is only as trustworthy as its least trustworthy input. */
function minConfidence(meds) {
  return meds.reduce((lowest, m) => Math.min(lowest, m.resolutionConfidence ?? 0), 1)
}

function findDuplicateSalts(meds) {
  const bySalt = new Map()

  for (const m of meds) {
    for (const salt of m.salts) {
      if (!bySalt.has(salt.saltId)) bySalt.set(salt.saltId, { salt, entries: [] })
      bySalt.get(salt.saltId).entries.push({ med: m, salt })
    }
  }

  const findings = []

  for (const { salt, entries } of bySalt.values()) {
    // Distinct medicines only — one FDC listing a salt once is not a duplicate.
    const distinctMeds = [...new Set(entries.map(e => e.med.id))]
    if (distinctMeds.length < 2) continue

    const computable = entries.every(
      e => e.salt.strengthMg != null && e.med.frequencyPerDay != null
    )
    const totalDailyMg = computable
      ? entries.reduce((sum, e) => sum + e.salt.strengthMg * e.med.frequencyPerDay, 0)
      : null

    const maxDailyMg = salt.maxDailyMg ?? null
    const exceeds = totalDailyMg != null && maxDailyMg != null && totalDailyMg > maxDailyMg

    const contributing = entries.map(e => e.med)

    findings.push({
      type: 'duplicate_salt',
      severity: exceeds ? 'major' : 'moderate',
      salts: [salt.name],
      medications: contributing.map(m => m.rawName),
      mechanism: `${contributing.length} medicines each contain ${salt.name}.`,
      advice: exceeds
        ? `Combined ${salt.name} exceeds the usual daily maximum. Discuss with your doctor before taking these together.`
        : `These medicines both contain ${salt.name}. Mention this to your doctor.`,
      sourceRef: 'Composition analysis',
      confidence: minConfidence(contributing),
      details: { totalDailyMg, maxDailyMg },
    })
  }

  return findings
}

export function checkInteractions(meds, rules) {
  const known = resolvedMeds(meds ?? [])
  const findings = [...findDuplicateSalts(known)]

  return findings.sort((a, b) => {
    if (a.type === 'duplicate_salt' && b.type !== 'duplicate_salt') return -1
    if (b.type === 'duplicate_salt' && a.type !== 'duplicate_salt') return 1
    return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
  })
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- interactions`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/interactions.js src/lib/meds/interactions.test.js
git commit -m "feat: duplicate salt detection with daily exposure summing"
```

---

### Task 9: `interactions.js` — pairwise rules and unverified reporting

**Files:**
- Modify: `src/lib/meds/interactions.js`
- Test: `src/lib/meds/interactions.test.js` (append)

**Interfaces:**
- Consumes: `checkInteractions` from Task 8
- Produces: same signature, now also emitting `'interaction'` and `'unverified_input'` findings

- [ ] **Step 1: Append the failing tests**

Append to `src/lib/meds/interactions.test.js`:

```js
const warfarin  = { saltId: 's-warf', name: 'warfarin',  maxDailyMg: 10 }
const ibuprofen2 = { saltId: 's-ibu', name: 'ibuprofen', maxDailyMg: 2400 }

const warfarinNsaidRule = {
  saltAId: 's-ibu',            // 's-ibu' < 's-warf'
  saltBId: 's-warf',
  severity: 'major',
  mechanism: 'NSAIDs increase bleeding risk with anticoagulants.',
  clinicalAdvice: 'Bleeding risk is raised. Discuss with your doctor.',
  separationHours: null,
  sourceRef: 'ONC High Priority',
}

function pairMeds() {
  return [
    {
      id: 'm1', rawName: 'Warf 5', resolutionSource: 'seed', resolutionConfidence: 1,
      frequencyPerDay: 1, salts: [{ ...warfarin, strengthMg: 5 }],
    },
    {
      id: 'm2', rawName: 'Brufen 400', resolutionSource: 'seed', resolutionConfidence: 1,
      frequencyPerDay: 2, salts: [{ ...ibuprofen2, strengthMg: 400 }],
    },
  ]
}

describe('pairwise interaction rules', () => {
  it('matches a rule regardless of medicine order', () => {
    const forward = checkInteractions(pairMeds(), [warfarinNsaidRule])
    const reverse = checkInteractions(pairMeds().reverse(), [warfarinNsaidRule])
    expect(forward).toHaveLength(1)
    expect(reverse).toHaveLength(1)
    expect(forward[0].type).toBe('interaction')
    expect(forward[0].severity).toBe('major')
  })

  it('carries mechanism, advice and source from the rule', () => {
    const [f] = checkInteractions(pairMeds(), [warfarinNsaidRule])
    expect(f.mechanism).toBe(warfarinNsaidRule.mechanism)
    expect(f.advice).toBe(warfarinNsaidRule.clinicalAdvice)
    expect(f.sourceRef).toBe('ONC High Priority')
    expect(f.salts.sort()).toEqual(['ibuprofen', 'warfarin'])
  })

  it('emits nothing when no rule matches', () => {
    expect(checkInteractions(pairMeds(), [])).toEqual([])
  })

  it('does not flag two interacting salts inside one FDC', () => {
    const single = [{
      id: 'm1', rawName: 'Some Combo', resolutionSource: 'seed', resolutionConfidence: 1,
      frequencyPerDay: 1,
      salts: [{ ...warfarin, strengthMg: 5 }, { ...ibuprofen2, strengthMg: 400 }],
    }]
    expect(checkInteractions(single, [warfarinNsaidRule])).toEqual([])
  })

  it('propagates the lowest input confidence into the finding', () => {
    const meds = pairMeds()
    meds[1].resolutionSource = 'llm'
    meds[1].resolutionConfidence = 0.5
    const [f] = checkInteractions(meds, [warfarinNsaidRule])
      .filter(x => x.type === 'interaction')
    expect(f.confidence).toBe(0.5)
  })

  it('reports unresolved and llm-resolved medicines as unverified input', () => {
    const meds = [
      ...pairMeds(),
      {
        id: 'm3', rawName: 'Squiggle', resolutionSource: 'unresolved',
        resolutionConfidence: 0, frequencyPerDay: 1, salts: [],
      },
    ]
    const unverified = checkInteractions(meds, [])
      .filter(f => f.type === 'unverified_input')
    expect(unverified).toHaveLength(1)
    expect(unverified[0].severity).toBe('info')
    expect(unverified[0].medications).toEqual(['Squiggle'])
  })

  it('emits no unverified finding when every medicine is seed-resolved', () => {
    const unverified = checkInteractions(pairMeds(), [])
      .filter(f => f.type === 'unverified_input')
    expect(unverified).toEqual([])
  })

  it('sorts duplicates first, then by severity, with info last', () => {
    const meds = [
      ...pairMeds(),
      {
        id: 'm3', rawName: 'Dolo 650', resolutionSource: 'seed', resolutionConfidence: 1,
        frequencyPerDay: 2,
        salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
      },
      {
        id: 'm4', rawName: 'Calpol 650', resolutionSource: 'seed', resolutionConfidence: 1,
        frequencyPerDay: 2,
        salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
      },
      {
        id: 'm5', rawName: 'Mystery', resolutionSource: 'unresolved',
        resolutionConfidence: 0, frequencyPerDay: 1, salts: [],
      },
    ]
    const types = checkInteractions(meds, [warfarinNsaidRule]).map(f => f.type)
    expect(types[0]).toBe('duplicate_salt')
    expect(types[types.length - 1]).toBe('unverified_input')
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- interactions`
Expected: FAIL — the new `interaction` and `unverified_input` assertions fail; Task 8's tests still pass.

- [ ] **Step 3: Implement**

In `src/lib/meds/interactions.js`, add these two functions above `checkInteractions`:

```js
function findRuleInteractions(meds, rules) {
  if (!rules?.length) return []

  const ruleByPair = new Map()
  for (const r of rules) ruleByPair.set(`${r.saltAId}|${r.saltBId}`, r)

  // saltId → the medicines delivering it
  const medsBySalt = new Map()
  for (const m of meds) {
    for (const salt of m.salts) {
      if (!medsBySalt.has(salt.saltId)) medsBySalt.set(salt.saltId, { salt, meds: [] })
      medsBySalt.get(salt.saltId).meds.push(m)
    }
  }

  const saltIds = [...medsBySalt.keys()]
  const findings = []

  for (let i = 0; i < saltIds.length; i++) {
    for (let j = i + 1; j < saltIds.length; j++) {
      // Canonical ordering must match the rule table's salt_a_id < salt_b_id constraint.
      const [a, b] = [saltIds[i], saltIds[j]].sort()
      const rule = ruleByPair.get(`${a}|${b}`)
      if (!rule) continue

      const entryA = medsBySalt.get(a)
      const entryB = medsBySalt.get(b)

      const involved = [...new Set([...entryA.meds, ...entryB.meds])]
      // Both salts coming from the same single product is a formulation choice,
      // not a prescribing conflict — don't warn about it.
      if (involved.length < 2) continue

      findings.push({
        type: 'interaction',
        severity: rule.severity,
        salts: [entryA.salt.name, entryB.salt.name],
        medications: involved.map(m => m.rawName),
        mechanism: rule.mechanism,
        advice: rule.clinicalAdvice,
        sourceRef: rule.sourceRef,
        confidence: minConfidence(involved),
        details: rule.separationHours != null
          ? { separationHours: rule.separationHours }
          : null,
      })
    }
  }

  return findings
}

function findUnverifiedInput(meds) {
  const shaky = meds.filter(
    m => m.resolutionSource === 'unresolved' || m.resolutionSource === 'llm'
  )
  if (shaky.length === 0) return []

  const unresolvedCount = shaky.filter(m => m.resolutionSource === 'unresolved').length

  return [{
    type: 'unverified_input',
    severity: 'info',
    salts: [],
    medications: shaky.map(m => m.rawName),
    mechanism: unresolvedCount > 0
      ? 'Some medicines could not be identified, so they were left out of the checks above.'
      : 'Some medicine compositions were identified automatically and have not been verified.',
    advice: 'Confirm these medicines so the checks above can include them.',
    sourceRef: 'Resolution status',
    confidence: 1,
    details: { unresolvedCount, total: shaky.length },
  }]
}
```

Then replace the body of `checkInteractions`:

```js
export function checkInteractions(meds, rules) {
  const all = meds ?? []
  const known = resolvedMeds(all)

  const findings = [
    ...findDuplicateSalts(known),
    ...findRuleInteractions(known, rules),
    ...findUnverifiedInput(all),
  ]

  return findings.sort((a, b) => {
    if (a.type === 'duplicate_salt' && b.type !== 'duplicate_salt') return -1
    if (b.type === 'duplicate_salt' && a.type !== 'duplicate_salt') return 1
    return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
  })
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- interactions`
Expected: PASS, 16 tests (8 from Task 8, 8 new).

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/interactions.js src/lib/meds/interactions.test.js
git commit -m "feat: pairwise interaction rules and unverified input reporting"
```

---

### Task 10: `scheduler.js` — slot placement

**Files:**
- Create: `src/lib/meds/scheduler.js`
- Test: `src/lib/meds/scheduler.test.js`

**Interfaces:**
- Consumes: `SLOT_NAMES` from `./frequency`
- Produces:
  - `DEFAULT_PREFS = { wake:'07:00', sleep:'23:00', meals:{ breakfast:'08:00', lunch:'13:00', dinner:'20:00' } }`
  - `buildSchedule(meds, rules, prefs) → { doses, asNeeded, conflicts }`
  - dose: `{ medId, medication, time:'HH:MM', doseText, foodRelation, slot, shifted:boolean, reason:string|null }`

Scheduler input extends the interaction med shape with `slots: string[]`, `asNeeded: boolean`, `doseText: string|null`, `foodRelation: 'before'|'after'|'with'|null`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/scheduler.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { buildSchedule, DEFAULT_PREFS } from './scheduler'

function med(over = {}) {
  return {
    id: 'm1',
    rawName: 'Dolo 650',
    doseText: '1 tablet',
    slots: ['morning', 'night'],
    asNeeded: false,
    foodRelation: null,
    frequencyPerDay: 2,
    salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
    ...over,
  }
}

describe('slot placement', () => {
  it('places doses at the anchor time for each slot', () => {
    const { doses } = buildSchedule([med()], [], DEFAULT_PREFS)
    expect(doses.map(d => d.time)).toEqual(['08:00', '20:00'])
  })

  it('emits exactly one dose per slot', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning', 'afternoon', 'night'], frequencyPerDay: 3 })],
      [], DEFAULT_PREFS
    )
    expect(doses).toHaveLength(3)
  })

  it('shifts 30 minutes earlier for before-food', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1, foodRelation: 'before' })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].time).toBe('07:30')
  })

  it('shifts 30 minutes later for after-food', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1, foodRelation: 'after' })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].time).toBe('08:30')
  })

  it('uses the meal time exactly for with-food', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1, foodRelation: 'with' })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].time).toBe('08:00')
  })

  it('routes as-needed medicines away from the timeline', () => {
    const { doses, asNeeded } = buildSchedule(
      [med({ asNeeded: true, slots: [], frequencyPerDay: 0 })],
      [], DEFAULT_PREFS
    )
    expect(doses).toEqual([])
    expect(asNeeded).toHaveLength(1)
    expect(asNeeded[0].medication).toBe('Dolo 650')
  })

  it('sorts doses chronologically across medicines', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Night Med', slots: ['night'], frequencyPerDay: 1 }),
      med({ id: 'm2', rawName: 'Morning Med', slots: ['morning'], frequencyPerDay: 1 }),
    ]
    const { doses } = buildSchedule(meds, [], DEFAULT_PREFS)
    expect(doses.map(d => d.medication)).toEqual(['Morning Med', 'Night Med'])
  })

  it('carries doseText through unchanged', () => {
    const { doses } = buildSchedule(
      [med({ doseText: '2 tablets', slots: ['morning'], frequencyPerDay: 1 })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].doseText).toBe('2 tablets')
  })

  it('skips medicines with no slots', () => {
    const { doses } = buildSchedule(
      [med({ slots: [], frequencyPerDay: null, asNeeded: false })],
      [], DEFAULT_PREFS
    )
    expect(doses).toEqual([])
  })

  it('honours custom preferences', () => {
    const prefs = {
      wake: '05:00', sleep: '22:00',
      meals: { breakfast: '06:00', lunch: '12:00', dinner: '19:00' },
    }
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1 })], [], prefs
    )
    expect(doses[0].time).toBe('06:00')
  })

  it('never alters the prescribed dose count', () => {
    const meds = [
      med({ id: 'm1', slots: ['morning', 'night'], frequencyPerDay: 2 }),
      med({ id: 'm2', rawName: 'Other', slots: ['morning', 'afternoon', 'night'], frequencyPerDay: 3 }),
    ]
    const { doses } = buildSchedule(meds, [], DEFAULT_PREFS)
    for (const m of meds) {
      expect(doses.filter(d => d.medId === m.id)).toHaveLength(m.frequencyPerDay)
    }
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- scheduler`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/meds/scheduler.js`:

```js
/**
 * Pure schedule builder.
 *
 * Maps prescribed frequency onto clock times, honouring food instructions and
 * required gaps between medicines. It never changes what or how much is taken —
 * only when.
 */

export const DEFAULT_PREFS = {
  wake: '07:00',
  sleep: '23:00',
  meals: { breakfast: '08:00', lunch: '13:00', dinner: '20:00' },
}

const FOOD_OFFSET_MIN = { before: -30, after: 30, with: 0 }

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function toHHMM(minutes) {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Anchor time in minutes for each slot name. */
function slotAnchors(prefs) {
  const { meals, sleep } = prefs
  return {
    morning: toMinutes(meals.breakfast),
    afternoon: toMinutes(meals.lunch),
    evening: toMinutes(meals.dinner),
    // 'night' means bedtime when a separate evening slot already covers dinner.
    night: toMinutes(sleep) - 60,
  }
}

function placeDoses(meds, prefs) {
  const anchors = slotAnchors(prefs)
  const doses = []

  for (const m of meds) {
    if (m.asNeeded || !m.slots?.length) continue

    // A three-slot regimen has no separate evening dose, so 'night' sits at dinner.
    const usesEvening = m.slots.includes('evening')

    for (const slot of m.slots) {
      let minutes = slot === 'night' && !usesEvening
        ? toMinutes(prefs.meals.dinner)
        : anchors[slot]

      if (m.foodRelation) minutes += FOOD_OFFSET_MIN[m.foodRelation]

      doses.push({
        medId: m.id,
        medication: m.rawName,
        doseText: m.doseText ?? null,
        foodRelation: m.foodRelation ?? null,
        slot,
        minutes,
        fixed: Boolean(m.foodRelation),
        salts: m.salts ?? [],
        shifted: false,
        reason: null,
      })
    }
  }

  return doses
}

function present(dose) {
  return {
    medId: dose.medId,
    medication: dose.medication,
    time: toHHMM(dose.minutes),
    doseText: dose.doseText,
    foodRelation: dose.foodRelation,
    slot: dose.slot,
    shifted: dose.shifted,
    reason: dose.reason,
  }
}

export function buildSchedule(meds, rules, prefs = DEFAULT_PREFS) {
  const list = meds ?? []

  const asNeeded = list
    .filter(m => m.asNeeded)
    .map(m => ({
      medId: m.id,
      medication: m.rawName,
      doseText: m.doseText ?? null,
      foodRelation: m.foodRelation ?? null,
    }))

  const doses = placeDoses(list, prefs)
  doses.sort((a, b) => a.minutes - b.minutes)

  return { doses: doses.map(present), asNeeded, conflicts: [] }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- scheduler`
Expected: PASS, 11 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/scheduler.js src/lib/meds/scheduler.test.js
git commit -m "feat: schedule slot placement with meal anchoring"
```

---

### Task 11: `scheduler.js` — separation and conflicts

**Files:**
- Modify: `src/lib/meds/scheduler.js`
- Test: `src/lib/meds/scheduler.test.js` (append)

**Interfaces:**
- Consumes: `buildSchedule` from Task 10
- Produces: same signature, now populating `conflicts` and setting `shifted`/`reason` on moved doses

- [ ] **Step 1: Append the failing tests**

Append to `src/lib/meds/scheduler.test.js`:

```js
const thyroxine = { saltId: 's-thyr', name: 'levothyroxine', strengthMg: 0.05, maxDailyMg: 0.3 }
const calcium   = { saltId: 's-cal',  name: 'calcium carbonate', strengthMg: 500, maxDailyMg: 2500 }

const separationRule = {
  saltAId: 's-cal',           // 's-cal' < 's-thyr'
  saltBId: 's-thyr',
  severity: 'moderate',
  mechanism: 'Calcium binds levothyroxine in the gut and reduces its absorption.',
  clinicalAdvice: 'Separate these doses by at least 4 hours.',
  separationHours: 4,
  sourceRef: 'Product labelling',
}

function separationPair(over = {}) {
  return [
    {
      id: 'm1', rawName: 'Thyronorm 50', doseText: '1 tablet',
      slots: ['morning'], asNeeded: false, foodRelation: null,
      frequencyPerDay: 1, salts: [thyroxine], ...over.a,
    },
    {
      id: 'm2', rawName: 'Shelcal 500', doseText: '1 tablet',
      slots: ['morning'], asNeeded: false, foodRelation: null,
      frequencyPerDay: 1, salts: [calcium], ...over.b,
    },
  ]
}

describe('separation rules', () => {
  it('leaves doses alone when no separation rule applies', () => {
    const { doses, conflicts } = buildSchedule(separationPair(), [], DEFAULT_PREFS)
    expect(doses.every(d => d.shifted === false)).toBe(true)
    expect(conflicts).toEqual([])
  })

  it('separates two doses that would otherwise collide', () => {
    const { doses } = buildSchedule(separationPair(), [separationRule], DEFAULT_PREFS)
    const [first, second] = doses.map(d => d.time.split(':').map(Number))
    const gapMinutes = (second[0] * 60 + second[1]) - (first[0] * 60 + first[1])
    expect(gapMinutes).toBeGreaterThanOrEqual(240)
  })

  it('marks the moved dose and explains why', () => {
    const { doses } = buildSchedule(separationPair(), [separationRule], DEFAULT_PREFS)
    const moved = doses.find(d => d.shifted)
    expect(moved).toBeDefined()
    expect(moved.reason).toContain('4')
    expect(moved.reason.toLowerCase()).toContain('levothyroxine')
  })

  it('never moves a food-anchored dose', () => {
    const meds = separationPair({ a: { foodRelation: 'before' } })
    const { doses } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    const thyroxineDose = doses.find(d => d.medId === 'm1')
    expect(thyroxineDose.shifted).toBe(false)
    expect(thyroxineDose.time).toBe('07:30')
  })

  it('raises a conflict when both doses are fixed', () => {
    const meds = separationPair({
      a: { foodRelation: 'before' },
      b: { foodRelation: 'after' },
    })
    const { conflicts } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].requiredHours).toBe(4)
    expect(conflicts[0].medications.sort()).toEqual(['Shelcal 500', 'Thyronorm 50'])
  })

  it('raises a conflict when separation would push past bedtime', () => {
    const meds = separationPair({
      a: { slots: ['night'] },
      b: { slots: ['night'] },
    })
    const { conflicts } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    expect(conflicts).toHaveLength(1)
  })

  it('preserves the prescribed dose count while separating', () => {
    const meds = separationPair({
      a: { slots: ['morning', 'night'], frequencyPerDay: 2 },
    })
    const { doses } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    expect(doses.filter(d => d.medId === 'm1')).toHaveLength(2)
    expect(doses.filter(d => d.medId === 'm2')).toHaveLength(1)
  })

  it('never alters doseText or foodRelation', () => {
    const meds = separationPair()
    const { doses } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    for (const d of doses) {
      expect(d.doseText).toBe('1 tablet')
      expect(d.foodRelation).toBeNull()
    }
  })

  it('keeps every dose within waking hours', () => {
    const { doses } = buildSchedule(separationPair(), [separationRule], DEFAULT_PREFS)
    for (const d of doses) {
      expect(d.time >= '07:00').toBe(true)
      expect(d.time <= '23:00').toBe(true)
    }
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- scheduler`
Expected: FAIL — separation assertions fail; Task 10's 11 tests still pass.

- [ ] **Step 3: Implement**

In `src/lib/meds/scheduler.js`, add above `buildSchedule`:

```js
/** Builds a lookup of salt-pair → required separation in minutes. */
function separationIndex(rules) {
  const index = new Map()
  for (const r of rules ?? []) {
    if (r.separationHours == null) continue
    index.set(`${r.saltAId}|${r.saltBId}`, {
      minutes: r.separationHours * 60,
      hours: r.separationHours,
      mechanism: r.mechanism,
    })
  }
  return index
}

function lookupSeparation(index, dosesA, dosesB) {
  for (const sa of dosesA.salts) {
    for (const sb of dosesB.salts) {
      const [a, b] = [sa.saltId, sb.saltId].sort()
      const hit = index.get(`${a}|${b}`)
      if (hit) return { ...hit, saltA: sa, saltB: sb }
    }
  }
  return null
}

/**
 * Pushes colliding doses apart. Food-anchored doses are immovable; if neither
 * dose can move, or moving would run past bedtime, a conflict is raised instead
 * of silently producing an unsafe schedule.
 */
function applySeparation(doses, rules, prefs) {
  const index = separationIndex(rules)
  const conflicts = []
  if (index.size === 0) return { conflicts }

  const latest = toMinutes(prefs.sleep)

  for (let i = 0; i < doses.length; i++) {
    for (let j = i + 1; j < doses.length; j++) {
      const a = doses[i]
      const b = doses[j]
      if (a.medId === b.medId) continue

      const rule = lookupSeparation(index, a, b)
      if (!rule) continue

      const gap = Math.abs(a.minutes - b.minutes)
      if (gap >= rule.minutes) continue

      const earlier = a.minutes <= b.minutes ? a : b
      const later = earlier === a ? b : a
      const target = earlier.minutes + rule.minutes

      const movable = !later.fixed ? later : (!earlier.fixed ? earlier : null)

      if (movable === null || target > latest) {
        conflicts.push({
          medications: [a.medication, b.medication],
          salts: [rule.saltA.name, rule.saltB.name],
          requiredHours: rule.hours,
          reason: `${a.medication} and ${b.medication} need ${rule.hours} hours between them, which does not fit within waking hours at their prescribed times.`,
        })
        continue
      }

      if (movable === later) {
        later.minutes = target
      } else {
        // The later dose is fixed, so move the earlier one back behind it.
        const backwards = later.minutes - rule.minutes
        if (backwards < toMinutes(prefs.wake)) {
          conflicts.push({
            medications: [a.medication, b.medication],
            salts: [rule.saltA.name, rule.saltB.name],
            requiredHours: rule.hours,
            reason: `${a.medication} and ${b.medication} need ${rule.hours} hours between them, which does not fit within waking hours at their prescribed times.`,
          })
          continue
        }
        movable.minutes = backwards
      }

      movable.shifted = true
      movable.reason = `Moved ${rule.hours}h from ${
        movable === a ? b.medication : a.medication
      } — ${rule.mechanism}`
    }
  }

  return { conflicts }
}
```

Then replace the body of `buildSchedule`:

```js
export function buildSchedule(meds, rules, prefs = DEFAULT_PREFS) {
  const list = meds ?? []

  const asNeeded = list
    .filter(m => m.asNeeded)
    .map(m => ({
      medId: m.id,
      medication: m.rawName,
      doseText: m.doseText ?? null,
      foodRelation: m.foodRelation ?? null,
    }))

  const doses = placeDoses(list, prefs)
  const { conflicts } = applySeparation(doses, rules, prefs)

  doses.sort((a, b) => a.minutes - b.minutes)

  return { doses: doses.map(present), asNeeded, conflicts }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- scheduler`
Expected: PASS, 20 tests (11 from Task 10, 9 new).

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/scheduler.js src/lib/meds/scheduler.test.js
git commit -m "feat: dose separation with conflict detection"
```

---

### Task 12: `salt-resolver.js`

**Files:**
- Create: `src/lib/meds/salt-resolver.js`
- Test: `src/lib/meds/salt-resolver.test.js`

**Interfaces:**
- Consumes: `normalizeBrandName` from `./normalize`
- Produces:
  - `AUTO_ACCEPT = 0.85`, `CANDIDATE_MIN = 0.45`
  - `resolveBrand(rawName, deps) → resolution`
  - `deps` is `{ findExact, findSimilar, resolveWithLLM, cacheBrand }`, all async. Injecting them keeps this module testable without Supabase or Groq; the API layer (next plan) supplies real implementations.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/salt-resolver.test.js`:

```js
import { describe, it, expect, vi } from 'vitest'
import { resolveBrand, AUTO_ACCEPT, CANDIDATE_MIN } from './salt-resolver'

const doloSalts = [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }]
const doloBrand = { id: 'b-dolo', name: 'Dolo 650', source: 'seed', confidence: 1, salts: doloSalts }

function deps(over = {}) {
  return {
    findExact: vi.fn().mockResolvedValue(null),
    findSimilar: vi.fn().mockResolvedValue([]),
    resolveWithLLM: vi.fn().mockResolvedValue(null),
    cacheBrand: vi.fn().mockResolvedValue(null),
    ...over,
  }
}

describe('resolveBrand', () => {
  it('returns an exact match at full confidence', async () => {
    const d = deps({ findExact: vi.fn().mockResolvedValue(doloBrand) })
    const r = await resolveBrand('Tab. Dolo-650', d)

    expect(r.status).toBe('resolved')
    expect(r.source).toBe('seed')
    expect(r.confidence).toBe(1)
    expect(r.salts).toEqual(doloSalts)
    expect(d.findExact).toHaveBeenCalledWith('dolo 650')
  })

  it('does not call fuzzy or LLM lookup after an exact hit', async () => {
    const d = deps({ findExact: vi.fn().mockResolvedValue(doloBrand) })
    await resolveBrand('Dolo 650', d)

    expect(d.findSimilar).not.toHaveBeenCalled()
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('auto-accepts a similarity at or above the threshold', async () => {
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: doloBrand, similarity: 0.9 }]),
    })
    const r = await resolveBrand('Dolo 65O', d)

    expect(r.status).toBe('resolved')
    expect(r.confidence).toBe(0.9)
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('caps auto-accepted confidence at the stored brand confidence', async () => {
    const shaky = { ...doloBrand, source: 'llm', confidence: 0.5 }
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: shaky, similarity: 0.95 }]),
    })
    const r = await resolveBrand('Dolo 650', d)

    expect(r.confidence).toBe(0.5)
  })

  it('returns a confirmation candidate in the middle band', async () => {
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: doloBrand, similarity: 0.6 }]),
    })
    const r = await resolveBrand('Dolar 650', d)

    expect(r.status).toBe('needs_confirmation')
    expect(r.candidate.id).toBe('b-dolo')
    expect(r.similarity).toBe(0.6)
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('falls through to the LLM below the candidate threshold', async () => {
    const llmResult = { name: 'Xyzal 5', salts: [{ name: 'levocetirizine', strengthMg: 5 }] }
    const cached = {
      id: 'b-new', name: 'Xyzal 5', source: 'llm', confidence: 0.5,
      salts: [{ saltId: 's-lc', name: 'levocetirizine', strengthMg: 5, maxDailyMg: 5 }],
    }
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: doloBrand, similarity: 0.2 }]),
      resolveWithLLM: vi.fn().mockResolvedValue(llmResult),
      cacheBrand: vi.fn().mockResolvedValue(cached),
    })
    const r = await resolveBrand('Xyzal 5', d)

    expect(r.status).toBe('resolved')
    expect(r.source).toBe('llm')
    expect(r.confidence).toBe(0.5)
    expect(d.cacheBrand).toHaveBeenCalledWith('Xyzal 5', 'xyzal 5', llmResult.salts)
  })

  it('reports unresolved when every strategy fails', async () => {
    const r = await resolveBrand('Squiggle', deps())

    expect(r.status).toBe('unresolved')
    expect(r.source).toBe('unresolved')
    expect(r.confidence).toBe(0)
    expect(r.salts).toEqual([])
  })

  it('reports unresolved when the LLM returns no salts', async () => {
    const d = deps({ resolveWithLLM: vi.fn().mockResolvedValue({ name: 'X', salts: [] }) })
    const r = await resolveBrand('Squiggle', d)

    expect(r.status).toBe('unresolved')
    expect(d.cacheBrand).not.toHaveBeenCalled()
  })

  it('reports unresolved for empty input without calling any dependency', async () => {
    const d = deps()
    const r = await resolveBrand('   ', d)

    expect(r.status).toBe('unresolved')
    expect(d.findExact).not.toHaveBeenCalled()
  })

  it('survives a dependency throwing and degrades to unresolved', async () => {
    const d = deps({ resolveWithLLM: vi.fn().mockRejectedValue(new Error('groq down')) })
    const r = await resolveBrand('Squiggle', d)

    expect(r.status).toBe('unresolved')
  })

  it('picks the best candidate when several are returned', async () => {
    const other = { ...doloBrand, id: 'b-other', name: 'Dolar' }
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([
        { brand: other, similarity: 0.5 },
        { brand: doloBrand, similarity: 0.92 },
      ]),
    })
    const r = await resolveBrand('Dolo 650', d)

    expect(r.status).toBe('resolved')
    expect(r.brand.id).toBe('b-dolo')
  })

  it('exports thresholds in the documented order', () => {
    expect(AUTO_ACCEPT).toBe(0.85)
    expect(CANDIDATE_MIN).toBe(0.45)
    expect(AUTO_ACCEPT).toBeGreaterThan(CANDIDATE_MIN)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- salt-resolver`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `src/lib/meds/salt-resolver.js`:

```js
import { normalizeBrandName } from './normalize'

/**
 * Resolves a raw medicine name to a brand and its salt composition.
 *
 * Strategy, in order: exact match → trigram match → LLM fallback → unresolved.
 * All I/O arrives through `deps` so this module can be unit-tested without a
 * database or network, and so the API layer controls which client is used.
 */

export const AUTO_ACCEPT = 0.85
export const CANDIDATE_MIN = 0.45

function unresolved() {
  return {
    status: 'unresolved',
    source: 'unresolved',
    confidence: 0,
    brand: null,
    salts: [],
    candidate: null,
    similarity: null,
  }
}

function resolved(brand, source, confidence) {
  return {
    status: 'resolved',
    source,
    confidence,
    brand,
    salts: brand.salts ?? [],
    candidate: null,
    similarity: null,
  }
}

export async function resolveBrand(rawName, deps) {
  const { normalized } = normalizeBrandName(rawName)
  if (!normalized) return unresolved()

  try {
    // 1. Exact match on the normalised key.
    const exact = await deps.findExact(normalized)
    if (exact) return resolved(exact, exact.source, exact.confidence)

    // 2. Trigram similarity.
    const candidates = (await deps.findSimilar(normalized)) ?? []
    const best = candidates.reduce(
      (top, c) => (top === null || c.similarity > top.similarity ? c : top),
      null
    )

    if (best && best.similarity >= AUTO_ACCEPT) {
      // A fuzzy hit is never more trustworthy than the record it matched.
      const confidence = Math.min(best.similarity, best.brand.confidence ?? 1)
      return resolved(best.brand, best.brand.source, confidence)
    }

    if (best && best.similarity >= CANDIDATE_MIN) {
      return {
        status: 'needs_confirmation',
        source: 'unresolved',
        confidence: 0,
        brand: null,
        salts: [],
        candidate: best.brand,
        similarity: best.similarity,
      }
    }

    // 3. LLM fallback, cached for everyone who follows.
    const guess = await deps.resolveWithLLM(rawName)
    if (!guess?.salts?.length) return unresolved()

    const cached = await deps.cacheBrand(guess.name ?? rawName, normalized, guess.salts)
    if (!cached) return unresolved()

    return resolved(cached, 'llm', 0.5)
  } catch {
    // A failed lookup must degrade to "we don't know", never to a guess.
    return unresolved()
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- salt-resolver`
Expected: PASS, 12 tests.

- [ ] **Step 5: Run the whole suite**

Run: `npm test`
Expected: PASS, 70 tests across 5 files.

- [ ] **Step 6: Commit**

```bash
git add src/lib/meds/salt-resolver.js src/lib/meds/salt-resolver.test.js
git commit -m "feat: brand to salt resolver with injected dependencies"
```

---

## Done criteria

- [ ] `npm test` passes with 70 tests across 5 files
- [ ] All five tables exist in Supabase with seed data loaded and zero orphan brands
- [ ] `docs/spikes/abdm-drug-registry.md` records a GO/NO-GO decision with every cell filled
- [ ] No file in `src/lib/meds/` except `salt-resolver.js` imports Supabase, Groq, or `fetch`

Verify the last one:

```bash
grep -rlE "supabase|groq|fetch\(" src/lib/meds/ --include=*.js | grep -v test | grep -v salt-resolver
```

Expected: no output.

## Next plan

M4–M5 (API routes, `process-document` extension, and the `/patients/[id]/meds` UI) is a separate
plan, written after this one is executed and the engine's output shape has been exercised against
real data.
