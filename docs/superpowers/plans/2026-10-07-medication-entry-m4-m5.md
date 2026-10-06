# Medication Entry, Verification and Review (M4–M5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a patient's family add medicines by strip photo, by typing with suggestions, or by confirming prescription suggestions, verify each against the CDCI database, save several at once through a batch tray, and show interaction findings and a reminder-time schedule across all active medicines.

**Architecture:** New pure modules (`strip-verify`, `engine-input`, `medication-input`, `review`, `drafts`, `strip-read`) hold every decision and are unit tested without a database or network. Thin Next.js route handlers load data with the caller's JWT (RLS applies), call the pure modules and the existing M0–M3 engine unchanged, and return JSON. One new page, `/patients/[id]/meds`, composes small components. A single migration (`005`) adds columns, a unique index and two SQL search functions; the user applies it in the Supabase SQL editor.

**Tech Stack:** Next.js 14 App Router (JavaScript, `@/` alias), Supabase (`@supabase/supabase-js`), Groq vision model, Tailwind v4, framer-motion, Vitest 2 (`src/**/*.test.js`), Docker scratch Postgres for SQL verification.

**Spec:** `docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md` (builds on `2026-08-10-medication-intelligence-design.md`). **Prerequisite:** the M0–M3 + CDCI work on branch `worktree-medication-engine-core` (suite 153/153) and migrations `001`, `002`, seeds `001`–`003` and the CDCI load are applied on the live project (done 2026-10-07).

## Global Constraints

- **No LLM-derived compositions.** A salt reaches an interaction check only if it was printed on a strip, is stored in our `salts`/`brands` tables, or was chosen by the user from our salt list. `resolveWithLLM` and `cacheBrand` in the DB deps are stubs that return `null`.
- **Confirmation before every save.** Nothing is written without a confirmation card; prescription suggestions are written as `status = 'pending'` and only count after confirmation.
- **Pure modules stay pure.** Files `strip-verify.js`, `engine-input.js`, `medication-input.js`, `review.js`, `drafts.js`, `strip-read.js`, `suggestions.js` in `src/lib/meds/` MUST NOT import Supabase, Groq, `fetch`, `node:*`, or read the clock (dates arrive as arguments).
- **Auth:** every new route requires `Authorization: Bearer <jwt>`, verified through the anon client; per-user tables are queried with the caller's JWT so RLS applies. The service role is used only by `process-document` (already the case).
- **Resolution vocabulary (changed by this plan):** `resolution_source` is exactly `'seed' | 'cdci' | 'llm' | 'user_confirmed' | 'strip_printed' | 'unresolved'`; `entry_source` adds `'strip'`; `status` adds `'pending'`.
- **Confidence values:** strip `printed_only` = `0.7` (`strip_printed`); typed generic salt and user-resolved mismatch = `1.0` (`user_confirmed`); a verified strip caps at `0.95`; unresolved = `0`.
- **Batch writes are all-or-nothing:** one `insert` of an array, never a loop of inserts.
- **One open row** per patient and product: `(patient_id, coalesce(brand_id::text, 'raw:' || lower(raw_name)))` unique where `status in ('pending','active')`.
- **Wording:** findings say "discuss with your doctor"; the app never instructs to stop, start or change a medicine; a persistent informational-only disclaimer shows on the page.
- **Image limit:** the scan route accepts `image/jpeg`, `image/png`, `image/webp` up to 4,000,000 bytes (Vercel body limit is 4.5 MB); the browser resizes to ≤1600 px on the long edge first.
- **Module format:** ES modules in `src/`, extensionless relative imports (as in `src/lib/meds/`), Conventional Commits, `next.config.js` untouched. Commit with `git add <named files>` only (`.superpowers/` is untracked and not ignored; never `git add -A`).

## Review Focus

Input classes the spec implies that a casual suite would miss, most likely first. Each has a pinned test in the task that owns the code.

1. **Re-uploading or re-adding the same medicine** must not double-count it as a "duplicate salt". Pinned by Task 1 (unique index rejects a second open row), Task 4 (`dropDuplicateOpenRows`) and Task 7 (batch with a repeated product is rejected).
2. **A printed composition using pharmacopoeia suffixes or synonyms** ("Paracetamol IP", "Acetaminophen 0.65 g") must compare equal to the database composition. Pinned by Task 2.
3. **A strip photo that is blurred, rotated or not a strip** must end as `unreadable` and never create a medicine. Pinned by Task 2 (no composition, no brand) and Task 8 (model returns nulls).
4. **A forged or malformed save request** (bad frequency, unknown brand id, `resolution: 'brand'` with no brand, salt ids that do not exist, 50 rows) must be rejected whole, with nothing written. Pinned by Task 4 and Task 7.
5. **Old or duration-less prescriptions** must not silently count: OCR rows are `pending`, and an `active` row past its `end_date` is excluded at read time. Pinned by Task 3 (`isActive`) and Task 11 (`buildPendingRows` never emits `active`).

Known limits, deliberately not fixed here: vision accuracy on glare and curved foil is measured, not guaranteed (Task 12 produces the number); typed strengths for generic salts are only range-checked; the 18 interaction rules are still unsourced; photos are not stored (see Task 8).

**Spec deviations recorded by this plan** (Task 2 and Task 8 amend the spec file): a fifth strip outcome `database_only` (brand found, no printed composition to compare); strip photo storage is deferred (the `strip_photo_path` column is added but unused).

## File Structure

| File | Responsibility |
|---|---|
| `db/migrations/005_medication_entry.sql` | New columns, widened checks, unique open-row index, `match_brands`, `search_medicines` |
| `db/dev/verify_005.sql` | Assertions run on the scratch Postgres |
| `src/lib/meds/strip-verify.js` | `printedSaltName`, `toMg`, `lookupName`, `verifyStrip` (pure) |
| `src/lib/meds/strip-read.js` | `STRIP_PROMPT`, `parsePrinted` (pure) |
| `src/lib/meds/engine-input.js` | `isActive`, `toEngineMed`, `toEngineRule` (pure) |
| `src/lib/meds/medication-input.js` | `validateMedication`, `mergeDefaults`, `buildPatch`, `openRowKey` (pure) |
| `src/lib/meds/review.js` | `dropDuplicateOpenRows`, `mergeTray`, `assembleReview`, `buildReview` (pure) |
| `src/lib/meds/suggestions.js` | `toSuggestion`, `cleanQuery` (pure) |
| `src/lib/meds/drafts.js` | Client draft builders and `draftToPayload` (pure) |
| `src/lib/meds/ingest.js` | `buildPendingRows` for prescription suggestions (async, deps injected) |
| `src/lib/meds/db-deps.js` | `toBrand`, `makeDbDeps(client)` for `resolveBrand` |
| `src/lib/meds/review-data.js` | `loadMedData(client, patientId, extraRows)` (I/O) |
| `src/lib/api-auth.js` | `authenticate(request)`, `unauthorized()` |
| `src/lib/groq-errors.js` | `extractionError(err, tag)` moved out of `process-document` |
| `src/lib/meds-client.js` | Browser fetch wrappers, `fitWithin`, `resizeImage` |
| `src/app/api/medicines/search/route.js` | Autocomplete |
| `src/app/api/patients/[id]/medications/route.js` | `GET` list, `POST` batch create |
| `src/app/api/patients/[id]/medications/scan/route.js` | Read + verify a strip |
| `src/app/api/patients/[id]/review/route.js` | Findings + schedule |
| `src/app/api/patients/[id]/review/preview/route.js` | Findings for unsaved tray rows |
| `src/app/api/medications/[id]/route.js` | `PATCH` confirm / stop / edit / reminders |
| `src/components/med-search-box.js` | Debounced suggestion dropdown |
| `src/components/confirm-card.js` | Confirmation card for one draft |
| `src/components/med-tray.js` | Batch tray, applies-to-all, Save all |
| `src/components/med-list.js` | Active medicines, review queue, reminder toggle |
| `src/components/findings-panel.js` | Findings + disclaimer |
| `src/components/today-timeline.js` | Today's schedule with shift reasons |
| `src/app/patients/[id]/meds/page.js` | The page |
| `scripts/eval-strips.mjs` | Strip match-rate report from labelled photos |

Modified: `src/lib/meds/interactions.js` (flag `strip_printed` as unverified), `src/app/api/process-document/route.js` (import `groq-errors`, prompt fields, pending rows), `src/components/patient-card.js` (link), `docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md`, `docs/PROJECT-ROADMAP.md`.

---

### Task 1: Migration 005 and SQL functions, verified on a scratch Postgres

**Files:**
- Create: `db/migrations/005_medication_entry.sql`
- Create: `db/dev/verify_005.sql`

**Interfaces:**
- Produces (SQL): `match_brands(q text, min_sim real, lim int)` → `(id, name, normalized_name, manufacturer, source, confidence, similarity)`; `search_medicines(q text, lim int)` → `(kind, id, label, detail, rank)` with `kind` in `'brand' | 'salt'`; table columns `verification jsonb`, `custom_composition jsonb`, `strip_photo_path text`, `reminder_times text[]`, `reminders_enabled boolean`, `prescribed_by text`; unique index `pm_one_open_row`.

- [ ] **Step 1: Write the migration**

Create `db/migrations/005_medication_entry.sql`:

```sql
-- Medication entry (strip scan, typed entry, batch tray, reminders).
-- Run in the Supabase SQL editor after 001 and 002. Safe to run twice.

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
```

- [ ] **Step 2: Write the verification script**

Create `db/dev/verify_005.sql`:

```sql
\set ON_ERROR_STOP on
\pset pager off

-- Fixtures for the stubbed auth/patients tables.
insert into auth.users (id) values ('00000000-0000-0000-0000-000000000001') on conflict do nothing;
insert into patients (id) values ('00000000-0000-0000-0000-0000000000a1') on conflict do nothing;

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

-- 7. Running 005 twice is harmless is checked by the shell script (second apply).
select 'verify_005 passed' as result;
```

- [ ] **Step 3: Start the scratch database and apply everything**

Follow the repo's scratch recipe (memory: connect as `supabase_admin`, never touch `supabase_*_LTP` containers). Run each as a separate Bash call:

```bash
export MSYS_NO_PATHCONV=1
docker rm -f fd-meds-verify
docker run -d --name fd-meds-verify -e POSTGRES_PASSWORD=pw public.ecr.aws/supabase/postgres:17.6.1.127
docker cp db fd-meds-verify:/tmp/db
```

Wait until ready (use Monitor with an until-loop, not `sleep`):

```bash
until docker exec -e PGPASSWORD=pw fd-meds-verify psql -h 127.0.0.1 -U supabase_admin -d postgres -tAc "select 1" 2>/dev/null | grep -q 1; do sleep 2; done; echo ready
```

Apply in order with `P="docker exec -e PGPASSWORD=pw fd-meds-verify psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q"`: `-f /tmp/db/dev/scratch_stubs.sql`, then `001`, `002`, seeds `001`, `002`, `003` from `/tmp/db/`.

- [ ] **Step 4: Run the verification and confirm the pre-migration failure**

Before applying `005`, run `-f /tmp/db/dev/verify_005.sql`.
Expected: FAIL (an error such as `new row for relation "patient_medications" violates check constraint` or `function match_brands ... does not exist`). This proves the script tests something real.

- [ ] **Step 5: Apply 005 twice and verify**

Run `-f /tmp/db/migrations/005_medication_entry.sql`, then run it a second time (must succeed, "safe to run twice"), then `-f /tmp/db/dev/verify_005.sql`.
Expected: notices `ok: duplicate open row rejected`, `ok: match_brands(dolo 65) -> dolo 650`, `ok: dolo -> Dolo 650 / paracetamol 650 mg · Micro Labs`, `ok: combiflm -> Combiflam`, `ok: paracet -> paracetamol (generic)`, and a final `verify_005 passed`.

If `search_medicines(combiflm)` does not rank Combiflam first, lower nothing: the `%` operator uses `pg_trgm.similarity_threshold` (0.3 default); `combiflm` vs `combiflam` is well above it. If a check fails, fix the SQL, not the assertion.

- [ ] **Step 6: Remove the container and commit**

```bash
docker rm -f fd-meds-verify
```

```bash
git add db/migrations/005_medication_entry.sql db/dev/verify_005.sql
git commit -m "feat: migration 005 for strip entry, batch tray and medicine search" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Strip verification (pure)

**Files:**
- Create: `src/lib/meds/strip-verify.js`
- Test: `src/lib/meds/strip-verify.test.js`
- Modify: `docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md` (add the `database_only` outcome)

**Interfaces:**
- Consumes: `canonicalSaltName(raw)` from `./cdci/salt-names`; `normalizeBrandName` from `./normalize`; a `resolveBrand` result (`{status, brand, candidate, salts, ...}` where `brand.salts` is `[{saltId, name, strengthMg, maxDailyMg}]`).
- Produces:
  - `printedSaltName(raw: string): string`
  - `toMg(strength: number|null, unit: string|null): number|null`
  - `lookupName(printed: {brandName, strengthText}): string` (the string passed to `resolveBrand`)
  - `compareSalts(printedSalts, referenceSalts): Difference[]` — both lists `[{ name, strengthMg }]` in canonical vocabulary; `[]` means they agree (also used by Task 12's scorer)
  - `verifyStrip(printed, dbMatch, knownSalts): Verification` where `printed = { brandName, strengthText, composition: [{ salt, strength, unit }] }`, `knownSalts = Map<canonicalName, { saltId, name, maxDailyMg }>` and
    `Verification = { outcome: 'verified'|'mismatch'|'printed_only'|'database_only'|'unreadable', brand: object|null, viaCandidate: boolean, printedSalts: [{ name, strengthMg }], usableSalts: [{ saltId, name, strengthMg, maxDailyMg }], excludedSalts: string[], differences: [{ name, kind: 'missing'|'extra'|'strength', printedMg, dbMg }], reason: string|null }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/strip-verify.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { printedSaltName, toMg, lookupName, verifyStrip, compareSalts } from './strip-verify'

const dolo = {
  id: 'b-dolo', name: 'Dolo 650', source: 'cdci', confidence: 0.95,
  salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
}
const resolved = brand => ({ status: 'resolved', brand, salts: brand.salts })
const unresolved = { status: 'unresolved', brand: null, candidate: null, salts: [] }
const known = new Map([
  ['paracetamol', { saltId: 's-para', name: 'paracetamol', maxDailyMg: 3000 }],
  ['ibuprofen', { saltId: 's-ibu', name: 'ibuprofen', maxDailyMg: 2400 }],
])
const printed = (composition, brandName = 'Dolo 650') => ({ brandName, strengthText: null, composition })

describe('printedSaltName', () => {
  it('drops pharmacopoeia suffixes and maps synonyms', () => {
    expect(printedSaltName('Paracetamol IP')).toBe('paracetamol')
    expect(printedSaltName('Ibuprofen B.P.')).toBe('ibuprofen')
    expect(printedSaltName('Acetaminophen USP')).toBe('paracetamol')
    expect(printedSaltName('Pantoprazole Sodium IP')).toBe('pantoprazole')
  })
  it('returns an empty string for junk', () => {
    expect(printedSaltName(null)).toBe('')
    expect(printedSaltName('   ')).toBe('')
  })
})

describe('toMg', () => {
  it('converts plain mass units', () => {
    expect(toMg(650, 'mg')).toBe(650)
    expect(toMg(0.65, 'g')).toBeCloseTo(650)
    expect(toMg(250, 'mcg')).toBeCloseTo(0.25)
    expect(toMg(250, 'µg')).toBeCloseTo(0.25)
  })
  it('refuses concentrations, IU and missing values', () => {
    expect(toMg(200, 'mg/5ml')).toBeNull()
    expect(toMg(1000, 'iu')).toBeNull()
    expect(toMg(null, 'mg')).toBeNull()
    expect(toMg(650, null)).toBeNull()
  })
})

describe('lookupName', () => {
  it('adds a bare number from the strength text when the brand has none', () => {
    expect(lookupName({ brandName: 'Crocin', strengthText: '500 mg' })).toBe('Crocin 500')
  })
  it('leaves a brand that already carries a number alone', () => {
    expect(lookupName({ brandName: 'Dolo 650', strengthText: '650 mg' })).toBe('Dolo 650')
  })
  it('returns the brand alone when there is no strength text', () => {
    expect(lookupName({ brandName: 'Combiflam', strengthText: null })).toBe('Combiflam')
  })
})

describe('compareSalts', () => {
  it('returns nothing for equal lists regardless of order', () => {
    const a = [{ name: 'paracetamol', strengthMg: 325 }, { name: 'ibuprofen', strengthMg: 400 }]
    const b = [{ name: 'ibuprofen', strengthMg: 400 }, { name: 'paracetamol', strengthMg: 325 }]
    expect(compareSalts(a, b)).toEqual([])
  })
  it('tolerates float noise but not a real strength gap', () => {
    expect(compareSalts([{ name: 'x', strengthMg: 650.000001 }], [{ name: 'x', strengthMg: 650 }])).toEqual([])
    expect(compareSalts([{ name: 'x', strengthMg: 500 }], [{ name: 'x', strengthMg: 650 }])).toHaveLength(1)
  })
})

describe('verifyStrip', () => {
  it('verifies a matching composition, ignoring suffixes and unit spelling', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol IP', strength: 0.65, unit: 'g' }]), resolved(dolo), known)
    expect(v.outcome).toBe('verified')
    expect(v.brand.id).toBe('b-dolo')
    expect(v.differences).toEqual([])
  })

  it('verifies through a synonym', () => {
    const v = verifyStrip(printed([{ salt: 'Acetaminophen', strength: 650, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('verified')
  })

  it('reports a strength mismatch and keeps both sides', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol', strength: 500, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('mismatch')
    expect(v.differences).toEqual([{ name: 'paracetamol', kind: 'strength', printedMg: 500, dbMg: 650 }])
  })

  it('resolves printed salts to ids even on a mismatch, so the printed side can be chosen', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol', strength: 500, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('mismatch')
    expect(v.usableSalts).toEqual([{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }])
    expect(v.excludedSalts).toEqual([])
  })

  it('reports an extra printed salt and a missing one', () => {
    const extra = verifyStrip(printed([
      { salt: 'Paracetamol', strength: 650, unit: 'mg' },
      { salt: 'Ibuprofen', strength: 400, unit: 'mg' },
    ]), resolved(dolo), known)
    expect(extra.outcome).toBe('mismatch')
    expect(extra.differences.map(d => d.kind)).toEqual(['extra'])

    const missing = verifyStrip(printed([{ salt: 'Ibuprofen', strength: 400, unit: 'mg' }]), resolved(dolo), known)
    expect(missing.outcome).toBe('mismatch')
    expect(missing.differences.map(d => `${d.kind}:${d.name}`).sort()).toEqual(['extra:ibuprofen', 'missing:paracetamol'])
  })

  it('does not treat an unknown strength on either side as a mismatch', () => {
    const noDbStrength = { ...dolo, salts: [{ ...dolo.salts[0], strengthMg: null }] }
    const v = verifyStrip(printed([{ salt: 'Paracetamol', strength: 650, unit: 'mg' }]), resolved(noDbStrength), known)
    expect(v.outcome).toBe('verified')
    const v2 = verifyStrip(printed([{ salt: 'Paracetamol', strength: 5, unit: 'mg/ml' }]), resolved(dolo), known)
    expect(v2.outcome).toBe('verified')
  })

  it('compares against a fuzzy candidate and flags that it did', () => {
    const v = verifyStrip(
      printed([{ salt: 'Paracetamol', strength: 650, unit: 'mg' }], 'Dolo 65O'),
      { status: 'needs_confirmation', brand: null, candidate: dolo, salts: [] },
      known
    )
    expect(v.outcome).toBe('verified')
    expect(v.viaCandidate).toBe(true)
  })

  it('returns printed_only for an unknown brand with known salts', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol IP', strength: 500, unit: 'mg' }], 'Newbrand'), unresolved, known)
    expect(v.outcome).toBe('printed_only')
    expect(v.usableSalts).toEqual([{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }])
    expect(v.excludedSalts).toEqual([])
  })

  it('excludes printed salts that are not in our salt table instead of inventing them', () => {
    const v = verifyStrip(printed([
      { salt: 'Paracetamol', strength: 500, unit: 'mg' },
      { salt: 'Mysteriumcin', strength: 10, unit: 'mg' },
    ], 'Newbrand'), unresolved, known)
    expect(v.outcome).toBe('printed_only')
    expect(v.excludedSalts).toEqual(['mysteriumcin'])
    expect(v.usableSalts.map(s => s.name)).toEqual(['paracetamol'])
  })

  it('is unreadable when no printed salt is in our table', () => {
    const v = verifyStrip(printed([{ salt: 'Mysteriumcin', strength: 10, unit: 'mg' }], 'Newbrand'), unresolved, known)
    expect(v.outcome).toBe('unreadable')
    expect(v.reason).toBe('no_known_salts')
  })

  it('is database_only when the brand is found but nothing is printed to compare', () => {
    const v = verifyStrip(printed([]), resolved(dolo), known)
    expect(v.outcome).toBe('database_only')
    expect(v.brand.id).toBe('b-dolo')
  })

  it('is unreadable when nothing usable was read', () => {
    const v = verifyStrip({ brandName: null, strengthText: null, composition: [] }, unresolved, known)
    expect(v.outcome).toBe('unreadable')
    expect(v.reason).toBe('nothing_readable')
  })

  it('ignores composition rows with no salt name', () => {
    const v = verifyStrip(printed([{ salt: '', strength: 650, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('database_only')
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/strip-verify.test.js`
Expected: FAIL (`Cannot find module './strip-verify'` / import error).

- [ ] **Step 3: Implement**

Create `src/lib/meds/strip-verify.js`:

```js
import { canonicalSaltName } from './cdci/salt-names'

/**
 * Compares what a medicine strip says it contains with what our database says
 * the brand contains. Pure: no I/O. Both sides are mapped into one salt
 * vocabulary first, so "Paracetamol IP" and "acetaminophen" meet.
 */

// Pharmacopoeia marks printed after the ingredient ('Paracetamol IP').
const PHARMACOPOEIA = new Set(['ip', 'bp', 'usp', 'nf', 'ph', 'eur'])

const MASS_TO_MG = { mg: 1, g: 1000, mcg: 0.001, 'µg': 0.001, ug: 0.001, microgram: 0.001 }

// Strengths closer than this fraction agree ('0.65 g' vs '650 mg' float noise).
const TOLERANCE = 0.01

export function printedSaltName(raw) {
  const words = String(raw ?? '')
    .toLowerCase()
    .replace(/\./g, '') // 'B.P.' → 'bp', 'I.P.' → 'ip'
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  while (words.length > 1 && PHARMACOPOEIA.has(words[words.length - 1])) words.pop()
  const name = words.join(' ')
  return name ? canonicalSaltName(name) : ''
}

export function toMg(strength, unit) {
  if (typeof strength !== 'number' || !Number.isFinite(strength)) return null
  const factor = MASS_TO_MG[String(unit ?? '').toLowerCase().trim()]
  return factor == null ? null : strength * factor
}

/** The string handed to resolveBrand: the brand, plus a bare number from the strength if it has none. */
export function lookupName({ brandName, strengthText }) {
  const brand = String(brandName ?? '').trim()
  if (!brand || /\d/.test(brand)) return brand
  const num = String(strengthText ?? '').match(/\d+(?:\.\d+)?/)?.[0]
  return num ? `${brand} ${num}` : brand
}

function agree(a, b) {
  if (a == null || b == null) return true // cannot compare, so no evidence of a mismatch
  return Math.abs(a - b) <= TOLERANCE * Math.max(a, b, 1)
}

/**
 * Differences between two salt lists, each `[{ name, strengthMg }]` already in the
 * canonical vocabulary. Empty means the lists agree.
 */
export function compareSalts(printedSalts, referenceSalts) {
  const ref = new Map(referenceSalts.map(s => [s.name, s.strengthMg ?? null]))
  const pr = new Map(printedSalts.map(s => [s.name, s.strengthMg ?? null]))
  const differences = []
  for (const [name, mg] of pr) {
    if (!ref.has(name)) differences.push({ name, kind: 'extra', printedMg: mg, dbMg: null })
    else if (!agree(mg, ref.get(name))) {
      differences.push({ name, kind: 'strength', printedMg: mg, dbMg: ref.get(name) })
    }
  }
  for (const [name, mg] of ref) {
    if (!pr.has(name)) differences.push({ name, kind: 'missing', printedMg: null, dbMg: mg })
  }
  return differences
}

function result(outcome, extra = {}) {
  return {
    outcome,
    brand: null,
    viaCandidate: false,
    printedSalts: [],
    usableSalts: [],
    excludedSalts: [],
    differences: [],
    reason: null,
    ...extra,
  }
}

export function verifyStrip(printed, dbMatch, knownSalts) {
  const printedSalts = (printed?.composition ?? [])
    .map(c => ({ name: printedSaltName(c.salt), strengthMg: toMg(c.strength, c.unit) }))
    .filter(s => s.name)

  const viaCandidate = dbMatch?.status === 'needs_confirmation'
  const dbBrand = dbMatch?.status === 'resolved'
    ? dbMatch.brand
    : viaCandidate ? dbMatch.candidate : null

  if (printedSalts.length === 0) {
    return dbBrand
      ? result('database_only', { brand: dbBrand, viaCandidate })
      : result('unreadable', { reason: 'nothing_readable' })
  }

  // Only salts we actually hold may count; resolved for every outcome so a user
  // who prefers the printed side of a mismatch has salt ids to save.
  const usableSalts = []
  const excludedSalts = []
  for (const s of printedSalts) {
    const hit = knownSalts?.get(s.name)
    if (hit) usableSalts.push({ saltId: hit.saltId, name: hit.name, strengthMg: s.strengthMg, maxDailyMg: hit.maxDailyMg ?? null })
    else excludedSalts.push(s.name)
  }

  if (dbBrand) {
    const differences = compareSalts(printedSalts, dbBrand.salts ?? [])
    return result(differences.length === 0 ? 'verified' : 'mismatch', {
      brand: dbBrand, viaCandidate, printedSalts, usableSalts, excludedSalts, differences,
    })
  }

  if (usableSalts.length === 0) {
    return result('unreadable', { printedSalts, excludedSalts, reason: 'no_known_salts' })
  }
  return result('printed_only', { printedSalts, usableSalts, excludedSalts })
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/lib/meds/strip-verify.test.js`
Expected: PASS (all tests).

- [ ] **Step 5: Record the fifth outcome in the spec**

In `docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md` §5, change "four outcomes" wording to add a row to the outcome table directly after `verified`:

```
| `database_only` | Brand resolved but nothing legible was printed to compare | the brand's own source; confidence = min(brand, 0.95) | yes |
```

and add one sentence under the table: "A fuzzy candidate (`needs_confirmation`) is compared exactly like an exact match and the result is marked `viaCandidate`; the user always confirms on the card."

- [ ] **Step 6: Commit**

```bash
git add src/lib/meds/strip-verify.js src/lib/meds/strip-verify.test.js docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md
git commit -m "feat: strip composition verification against the brand database" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Engine input adapter and unverified flag for strip-only rows (pure)

**Files:**
- Create: `src/lib/meds/engine-input.js`
- Test: `src/lib/meds/engine-input.test.js`
- Modify: `src/lib/meds/interactions.js:128-146` (flag `strip_printed`)
- Modify: `src/lib/meds/interactions.test.js` (add one test)

**Interfaces:**
- Consumes: `parseFrequency(raw)` from `./frequency`.
- Produces:
  - `isActive(row, today: 'YYYY-MM-DD'): boolean` — `status === 'active'` and (`end_date` null or `end_date >= today`)
  - `toEngineMed(row, salts): EngineMed` where `row` is a `patient_medications` row (snake_case) and `salts` is `[{ saltId, name, strengthMg, maxDailyMg }]`; returns `{ id, rawName, resolutionSource, resolutionConfidence, salts, frequencyPerDay, unitsPerDay, asNeeded, slots, atBedtime, foodRelation, doseText }`
  - `toEngineRule(row): { saltAId, saltBId, severity, mechanism, clinicalAdvice, separationHours, sourceRef }` from an `interaction_rules` row

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/engine-input.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { isActive, toEngineMed, toEngineRule } from './engine-input'
import { checkInteractions } from './interactions'

const row = over => ({
  id: 'm1', raw_name: 'Dolo 650', resolution_source: 'cdci', resolution_confidence: '0.95',
  frequency_code: '1-0-1', frequency_per_day: 2, food_relation: 'after', dose_text: '1 tablet',
  status: 'active', end_date: null, ...over,
})
const para = [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }]

describe('isActive', () => {
  it('counts an active row with no end date', () => {
    expect(isActive(row(), '2026-10-07')).toBe(true)
  })
  it('counts a course that ends today and drops one that ended yesterday', () => {
    expect(isActive(row({ end_date: '2026-10-07' }), '2026-10-07')).toBe(true)
    expect(isActive(row({ end_date: '2026-10-06' }), '2026-10-07')).toBe(false)
  })
  it('never counts pending, stopped or completed rows', () => {
    for (const status of ['pending', 'stopped', 'completed']) {
      expect(isActive(row({ status }), '2026-10-07')).toBe(false)
    }
  })
})

describe('toEngineMed', () => {
  it('maps a row and its salts into the engine shape', () => {
    const m = toEngineMed(row(), para)
    expect(m).toMatchObject({
      id: 'm1', rawName: 'Dolo 650', resolutionSource: 'cdci', resolutionConfidence: 0.95,
      frequencyPerDay: 2, unitsPerDay: 2, asNeeded: false,
      slots: ['morning', 'night'], atBedtime: false, foodRelation: 'after', doseText: '1 tablet',
    })
    expect(m.salts).toEqual(para)
  })

  it('uses positional counts for units per day', () => {
    const m = toEngineMed(row({ frequency_code: '2-0-2', frequency_per_day: 2 }), para)
    expect(m.unitsPerDay).toBe(4)
  })

  it('leaves exposure unknown when the frequency is missing', () => {
    const m = toEngineMed(row({ frequency_code: null, frequency_per_day: null }), para)
    expect(m.unitsPerDay).toBeNull()
    expect(m.frequencyPerDay).toBeNull()
    expect(m.slots).toEqual([])
  })

  it('marks SOS as as-needed with no slots', () => {
    const m = toEngineMed(row({ frequency_code: 'SOS', frequency_per_day: 0 }), para)
    expect(m.asNeeded).toBe(true)
    expect(m.slots).toEqual([])
  })

  it('drops salts from an unresolved row so it cannot enter a check', () => {
    const m = toEngineMed(row({ resolution_source: 'unresolved', resolution_confidence: 0 }), para)
    expect(m.salts).toEqual([])
  })
})

describe('toEngineRule', () => {
  it('maps snake_case rule columns to the engine shape', () => {
    expect(toEngineRule({
      salt_a_id: 'a', salt_b_id: 'b', severity: 'major', mechanism: 'm',
      clinical_advice: 'adv', separation_hours: '4', source_ref: 'ref',
    })).toEqual({
      saltAId: 'a', saltBId: 'b', severity: 'major', mechanism: 'm',
      clinicalAdvice: 'adv', separationHours: 4, sourceRef: 'ref',
    })
  })
  it('keeps a missing separation as null', () => {
    expect(toEngineRule({ salt_a_id: 'a', salt_b_id: 'b', severity: 'minor', mechanism: 'm',
      clinical_advice: 'c', separation_hours: null, source_ref: 'r' }).separationHours).toBeNull()
  })
})

describe('strip-printed rows are reported as unverified', () => {
  it('adds an unverified_input finding for a strip_printed medicine', () => {
    const m = toEngineMed(row({ resolution_source: 'strip_printed', resolution_confidence: 0.7 }), para)
    const findings = checkInteractions([m], [])
    const unverified = findings.filter(f => f.type === 'unverified_input')
    expect(unverified).toHaveLength(1)
    expect(unverified[0].medications).toEqual(['Dolo 650'])
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/engine-input.test.js`
Expected: FAIL (module not found; the last test would also fail because `strip_printed` is not flagged yet).

- [ ] **Step 3: Implement the adapter**

Create `src/lib/meds/engine-input.js`:

```js
import { parseFrequency } from './frequency'

/**
 * Maps database rows into the shapes the pure engine modules expect.
 * No I/O: the caller loads salts and rules and passes them in.
 */

/** An active row whose course has not ended. `today` is 'YYYY-MM-DD'. */
export function isActive(row, today) {
  if (row.status !== 'active') return false
  return !row.end_date || row.end_date >= today
}

export function toEngineMed(row, salts) {
  const freq = parseFrequency(row.frequency_code)
  const unresolved = row.resolution_source === 'unresolved'

  return {
    id: row.id,
    rawName: row.raw_name,
    resolutionSource: row.resolution_source,
    resolutionConfidence: Number(row.resolution_confidence ?? 0),
    // An unresolved medicine carries no salts, so it can never enter a check.
    salts: unresolved ? [] : (salts ?? []),
    frequencyPerDay: row.frequency_per_day ?? freq.perDay,
    unitsPerDay: freq.parsed ? freq.unitsPerDay : null,
    asNeeded: freq.asNeeded,
    slots: freq.slots,
    atBedtime: freq.atBedtime,
    foodRelation: row.food_relation ?? null,
    doseText: row.dose_text ?? null,
  }
}

export function toEngineRule(row) {
  return {
    saltAId: row.salt_a_id,
    saltBId: row.salt_b_id,
    severity: row.severity,
    mechanism: row.mechanism,
    clinicalAdvice: row.clinical_advice,
    separationHours: row.separation_hours == null ? null : Number(row.separation_hours),
    sourceRef: row.source_ref,
  }
}
```

- [ ] **Step 4: Flag `strip_printed` in the interaction engine**

In `src/lib/meds/interactions.js`, change the `shaky` filter and message in `findUnverifiedInput`:

```js
  const shaky = meds.filter(
    m => m.resolutionSource === 'unresolved' || m.resolutionSource === 'llm' ||
      m.resolutionSource === 'strip_printed' || noSalts(m)
  )
```

and the second message string:

```js
      : 'Some medicine compositions were read from the strip or identified automatically and have not been verified against the database.',
```

(`unresolvedCount` logic is unchanged: only unresolved or salt-less rows are "left out".)

- [ ] **Step 5: Run the whole suite**

Run: `npx vitest run`
Expected: PASS, previous 153 plus the new tests (strip-verify and engine-input). No existing test asserts the old message string (verified by grep).

- [ ] **Step 6: Commit**

```bash
git add src/lib/meds/engine-input.js src/lib/meds/engine-input.test.js src/lib/meds/interactions.js
git commit -m "feat: engine input adapter and unverified flag for strip-only rows" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Medication input validation, patches and de-duplication (pure)

**Files:**
- Create: `src/lib/meds/medication-input.js`
- Test: `src/lib/meds/medication-input.test.js`
- Create: `src/lib/meds/review.js` (only `openRowKey`'s consumers arrive here: `dropDuplicateOpenRows`)
- Test: `src/lib/meds/review.test.js` (grows in Task 5)

**Interfaces:**
- Consumes: `parseFrequency` from `./frequency`.
- Produces:
  - `openRowKey(row): string` — `brand_id ?? 'raw:' + lower(raw_name)` (matches the SQL index)
  - `mergeDefaults(input, defaults): object` — fills `start_date`, `duration_days`, `prescribed_by` from `defaults` where the row's value is `undefined`/`null`/`''`
  - `validateMedication(input, brand): { ok: true, row } | { ok: false, error: string }`
    - `input` (from the browser): `{ raw_name, resolution: 'brand'|'strip_printed'|'user_confirmed'|'unresolved', brand_id?, entry_source: 'strip'|'manual', dose_text?, frequency_code?, food_relation?, start_date?, duration_days?, prescribed_by?, verification?, custom_composition?: [{ salt_id, strength_mg, unit }], reminder_times?: string[], reminders_enabled? }`
    - `brand`: the looked-up `{ id, source, confidence }` row or `null`
    - `row` (insert-ready minus `user_id`/`patient_id`): `{ raw_name, brand_id, resolution_source, resolution_confidence, dose_text, frequency_code, frequency_per_day, food_relation, start_date?, duration_days, prescribed_by, status: 'active', entry_source, verification, custom_composition, reminder_times, reminders_enabled }`
  - `buildPatch(body): { ok: true, patch } | { ok: false, error }` where `body = { action: 'confirm'|'stop'|'edit', ...fields }`
  - `dropDuplicateOpenRows(newRows, existingRows): { keep: row[], duplicates: row[] }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/medication-input.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { openRowKey, mergeDefaults, validateMedication, buildPatch } from './medication-input'

const brand = { id: 'b1', source: 'cdci', confidence: 0.95 }
const base = over => ({
  raw_name: 'Dolo 650', resolution: 'brand', brand_id: 'b1', entry_source: 'manual',
  frequency_code: 'BD', food_relation: 'after', dose_text: '1 tablet', ...over,
})

describe('openRowKey', () => {
  it('keys a resolved row by brand and an unresolved one by lower-cased name', () => {
    expect(openRowKey({ brand_id: 'b1', raw_name: 'X' })).toBe('b1')
    expect(openRowKey({ brand_id: null, raw_name: 'Mystery Pill' })).toBe('raw:mystery pill')
  })
})

describe('mergeDefaults', () => {
  it('fills only the blanks', () => {
    const merged = mergeDefaults(
      { raw_name: 'A', duration_days: null, start_date: '2026-10-01' },
      { start_date: '2026-09-01', duration_days: 5, prescribed_by: 'Dr Rao' }
    )
    expect(merged).toMatchObject({ start_date: '2026-10-01', duration_days: 5, prescribed_by: 'Dr Rao' })
  })
  it('works with no defaults', () => {
    expect(mergeDefaults({ raw_name: 'A' }, undefined)).toEqual({ raw_name: 'A' })
  })
})

describe('validateMedication', () => {
  it('builds an insert row from a typed brand, deriving trust from the database', () => {
    const r = validateMedication(base({ resolution_confidence: 1, resolution_source: 'seed' }), brand)
    expect(r.ok).toBe(true)
    expect(r.row).toMatchObject({
      raw_name: 'Dolo 650', brand_id: 'b1', resolution_source: 'cdci', resolution_confidence: 0.95,
      frequency_code: 'BD', frequency_per_day: 2, food_relation: 'after', status: 'active', entry_source: 'manual',
    })
  })

  it('caps a verified strip brand at 0.95', () => {
    const r = validateMedication(base({ entry_source: 'strip' }), { id: 'b1', source: 'seed', confidence: 1 })
    expect(r.row.resolution_confidence).toBe(0.95)
    expect(r.row.resolution_source).toBe('seed')
  })

  it('rejects resolution brand with no brand found', () => {
    expect(validateMedication(base(), null)).toEqual({ ok: false, error: 'Unknown brand' })
  })

  it('stores a printed-only strip with fixed 0.7 confidence and its composition', () => {
    const comp = [{ salt_id: 's1', strength_mg: 500, unit: 'mg' }]
    const r = validateMedication(
      { raw_name: 'Newbrand', resolution: 'strip_printed', entry_source: 'strip', custom_composition: comp }, null)
    expect(r.ok).toBe(true)
    expect(r.row).toMatchObject({ brand_id: null, resolution_source: 'strip_printed', resolution_confidence: 0.7 })
    expect(r.row.custom_composition).toEqual(comp)
  })

  it('requires a composition for strip_printed and for brand-less user_confirmed rows', () => {
    expect(validateMedication({ raw_name: 'X', resolution: 'strip_printed', entry_source: 'strip' }, null).ok).toBe(false)
    expect(validateMedication({ raw_name: 'X', resolution: 'user_confirmed', entry_source: 'manual' }, null).ok).toBe(false)
  })

  it('accepts a typed generic salt as user_confirmed at 1.0', () => {
    const r = validateMedication({
      raw_name: 'paracetamol 500 mg', resolution: 'user_confirmed', entry_source: 'manual',
      custom_composition: [{ salt_id: 's1', strength_mg: 500, unit: 'mg' }],
    }, null)
    expect(r.ok).toBe(true)
    expect(r.row.resolution_confidence).toBe(1)
  })

  it('accepts a user-resolved mismatch that keeps the database brand', () => {
    const r = validateMedication(base({ resolution: 'user_confirmed' }), brand)
    expect(r.ok).toBe(true)
    expect(r.row).toMatchObject({ brand_id: 'b1', resolution_source: 'user_confirmed', resolution_confidence: 1 })
  })

  it('saves unresolved text with confidence 0 and no brand or composition', () => {
    const r = validateMedication({ raw_name: 'squiggle', resolution: 'unresolved', entry_source: 'manual' }, null)
    expect(r.row).toMatchObject({ brand_id: null, resolution_source: 'unresolved', resolution_confidence: 0 })
    expect(validateMedication({ raw_name: 'x', resolution: 'unresolved', entry_source: 'manual', brand_id: 'b1' }, brand).ok).toBe(false)
  })

  it('rejects an unparseable frequency, a bad food relation, and a bad duration', () => {
    expect(validateMedication(base({ frequency_code: 'whenever' }), brand)).toEqual({ ok: false, error: 'Unrecognised frequency' })
    expect(validateMedication(base({ food_relation: 'during' }), brand).ok).toBe(false)
    expect(validateMedication(base({ duration_days: 0 }), brand).ok).toBe(false)
    expect(validateMedication(base({ duration_days: 5000 }), brand).ok).toBe(false)
    expect(validateMedication(base({ duration_days: 2.5 }), brand).ok).toBe(false)
  })

  it('stores a missing frequency as null so exposure stays unknown', () => {
    const r = validateMedication(base({ frequency_code: '' }), brand)
    expect(r.ok).toBe(true)
    expect(r.row.frequency_code).toBeNull()
    expect(r.row.frequency_per_day).toBeNull()
  })

  it('rejects an empty name, an unknown entry source and bad dates', () => {
    expect(validateMedication(base({ raw_name: '  ' }), brand).ok).toBe(false)
    expect(validateMedication(base({ entry_source: 'ocr' }), brand).ok).toBe(false)
    expect(validateMedication(base({ start_date: '07/10/2026' }), brand).ok).toBe(false)
  })

  it('rejects a malformed composition', () => {
    const bad = c => validateMedication({ raw_name: 'x', resolution: 'strip_printed', entry_source: 'strip', custom_composition: c }, null).ok
    expect(bad([])).toBe(false)
    expect(bad([{ strength_mg: 5, unit: 'mg' }])).toBe(false)
    expect(bad([{ salt_id: 's1', strength_mg: -1, unit: 'mg' }])).toBe(false)
  })

  it('validates reminder times and requires times when enabled', () => {
    expect(validateMedication(base({ reminder_times: ['08:00', '20:30'], reminders_enabled: true }), brand).ok).toBe(true)
    expect(validateMedication(base({ reminder_times: ['25:00'] }), brand).ok).toBe(false)
    expect(validateMedication(base({ reminder_times: [], reminders_enabled: true }), brand).ok).toBe(false)
  })
})

describe('buildPatch', () => {
  it('confirm sets active and applies edits', () => {
    const r = buildPatch({ action: 'confirm', frequency_code: 'TDS', duration_days: 5 })
    expect(r).toEqual({ ok: true, patch: { status: 'active', frequency_code: 'TDS', frequency_per_day: 3, duration_days: 5 } })
  })
  it('stop sets stopped and ignores other fields', () => {
    expect(buildPatch({ action: 'stop', dose_text: 'x' })).toEqual({ ok: true, patch: { status: 'stopped' } })
  })
  it('edit changes reminders without touching status', () => {
    const r = buildPatch({ action: 'edit', reminder_times: ['09:00'], reminders_enabled: true })
    expect(r.patch).toEqual({ reminder_times: ['09:00'], reminders_enabled: true })
  })
  it('never lets a client change trust fields', () => {
    const r = buildPatch({ action: 'edit', resolution_source: 'seed', brand_id: 'b9', user_id: 'u9', dose_text: '2 tablets' })
    expect(r.patch).toEqual({ dose_text: '2 tablets' })
  })
  it('rejects an unknown action, an empty edit, and a bad frequency', () => {
    expect(buildPatch({ action: 'delete' }).ok).toBe(false)
    expect(buildPatch({ action: 'edit' }).ok).toBe(false)
    expect(buildPatch({ action: 'edit', frequency_code: 'whenever' }).ok).toBe(false)
  })
})
```

Create `src/lib/meds/review.test.js` (first block; Task 5 extends it):

```js
import { describe, it, expect } from 'vitest'
import { dropDuplicateOpenRows } from './review'

describe('dropDuplicateOpenRows', () => {
  const existing = [
    { brand_id: 'b1', raw_name: 'Dolo 650', status: 'active' },
    { brand_id: null, raw_name: 'Mystery Pill', status: 'pending' },
    { brand_id: 'b2', raw_name: 'Old', status: 'stopped' },
  ]

  it('drops a row whose product is already open for the patient', () => {
    const { keep, duplicates } = dropDuplicateOpenRows(
      [{ brand_id: 'b1', raw_name: 'Dolo-650' }, { brand_id: 'b3', raw_name: 'Combiflam' }], existing)
    expect(keep.map(r => r.brand_id)).toEqual(['b3'])
    expect(duplicates.map(r => r.brand_id)).toEqual(['b1'])
  })

  it('matches unresolved rows by lower-cased name', () => {
    const { keep } = dropDuplicateOpenRows([{ brand_id: null, raw_name: 'MYSTERY PILL' }], existing)
    expect(keep).toEqual([])
  })

  it('does not treat a stopped row as open', () => {
    const { keep } = dropDuplicateOpenRows([{ brand_id: 'b2', raw_name: 'Old' }], existing)
    expect(keep).toHaveLength(1)
  })

  it('collapses repeats inside the new batch itself', () => {
    const { keep, duplicates } = dropDuplicateOpenRows(
      [{ brand_id: 'b9', raw_name: 'A' }, { brand_id: 'b9', raw_name: 'A again' }], [])
    expect(keep).toHaveLength(1)
    expect(duplicates).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/medication-input.test.js src/lib/meds/review.test.js`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `medication-input.js`**

Create `src/lib/meds/medication-input.js`:

```js
import { parseFrequency } from './frequency'

/**
 * Validation and shaping of medication data coming from the browser. Pure.
 * Trust fields (resolution source, confidence) are derived here from what the
 * database says about the brand, never copied from the request.
 */

const FOOD = new Set(['before', 'after', 'with'])
const ENTRY_SOURCES = new Set(['strip', 'manual'])
const RESOLUTIONS = new Set(['brand', 'strip_printed', 'user_confirmed', 'unresolved'])
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

const STRIP_CAP = 0.95
const PRINTED_ONLY_CONFIDENCE = 0.7

export function openRowKey(row) {
  return row.brand_id ?? `raw:${String(row.raw_name ?? '').toLowerCase()}`
}

const blank = v => v === undefined || v === null || v === ''

export function mergeDefaults(input, defaults) {
  const merged = { ...input }
  for (const key of ['start_date', 'duration_days', 'prescribed_by']) {
    if (blank(merged[key]) && !blank(defaults?.[key])) merged[key] = defaults[key]
  }
  return merged
}

function checkFrequency(code) {
  if (blank(code)) return { ok: true, code: null, perDay: null }
  const f = parseFrequency(code)
  return f.parsed ? { ok: true, code: f.code, perDay: f.perDay } : { ok: false }
}

function checkReminders(times, enabled) {
  const list = blank(times) ? null : times
  if (list !== null && (!Array.isArray(list) || !list.every(t => typeof t === 'string' && HHMM.test(t)))) {
    return { ok: false, error: 'Invalid reminder times' }
  }
  if (enabled === true && (!list || list.length === 0)) {
    return { ok: false, error: 'Reminders need at least one time' }
  }
  return { ok: true, times: list, enabled: enabled === true }
}

function checkComposition(comp) {
  if (!Array.isArray(comp) || comp.length === 0 || comp.length > 10) return false
  return comp.every(c =>
    c && typeof c.salt_id === 'string' && c.salt_id &&
    (c.strength_mg === null || (typeof c.strength_mg === 'number' && c.strength_mg > 0 && c.strength_mg < 100000)) &&
    typeof c.unit === 'string' && c.unit)
}

export function validateMedication(input, brand) {
  const name = String(input?.raw_name ?? '').trim()
  if (!name || name.length > 200) return { ok: false, error: 'Medicine name is required' }
  if (!ENTRY_SOURCES.has(input.entry_source)) return { ok: false, error: 'Invalid entry source' }
  if (!RESOLUTIONS.has(input.resolution)) return { ok: false, error: 'Invalid resolution' }

  const freq = checkFrequency(input.frequency_code)
  if (!freq.ok) return { ok: false, error: 'Unrecognised frequency' }

  if (!blank(input.food_relation) && !FOOD.has(input.food_relation)) {
    return { ok: false, error: 'Invalid food relation' }
  }
  if (!blank(input.duration_days) &&
      !(Number.isInteger(input.duration_days) && input.duration_days >= 1 && input.duration_days <= 3650)) {
    return { ok: false, error: 'Invalid duration' }
  }
  if (!blank(input.start_date) && !ISO_DATE.test(input.start_date)) {
    return { ok: false, error: 'Invalid start date' }
  }
  if (!blank(input.dose_text) && String(input.dose_text).length > 100) {
    return { ok: false, error: 'Dose text is too long' }
  }
  const reminders = checkReminders(input.reminder_times, input.reminders_enabled)
  if (!reminders.ok) return reminders

  // Trust is derived, never copied from the request.
  let source
  let confidence
  let brandId = null
  let composition = null

  switch (input.resolution) {
    case 'brand':
      if (!brand) return { ok: false, error: 'Unknown brand' }
      brandId = brand.id
      source = brand.source
      confidence = Number(brand.confidence)
      if (input.entry_source === 'strip') confidence = Math.min(confidence, STRIP_CAP)
      break
    case 'strip_printed':
      if (!checkComposition(input.custom_composition)) return { ok: false, error: 'A printed composition is required' }
      composition = input.custom_composition
      source = 'strip_printed'
      confidence = PRINTED_ONLY_CONFIDENCE
      break
    case 'user_confirmed':
      if (brand) brandId = brand.id
      else if (!checkComposition(input.custom_composition)) return { ok: false, error: 'A composition is required' }
      if (!brand) composition = input.custom_composition
      source = 'user_confirmed'
      confidence = 1
      break
    case 'unresolved':
      if (input.brand_id || input.custom_composition) {
        return { ok: false, error: 'An unresolved medicine cannot carry a brand or composition' }
      }
      source = 'unresolved'
      confidence = 0
      break
  }

  const row = {
    raw_name: name,
    brand_id: brandId,
    resolution_source: source,
    resolution_confidence: confidence,
    dose_text: blank(input.dose_text) ? null : String(input.dose_text),
    frequency_code: freq.code,
    frequency_per_day: freq.perDay,
    food_relation: blank(input.food_relation) ? null : input.food_relation,
    duration_days: blank(input.duration_days) ? null : input.duration_days,
    prescribed_by: blank(input.prescribed_by) ? null : String(input.prescribed_by).slice(0, 120),
    status: 'active',
    entry_source: input.entry_source,
    verification: input.verification ?? null,
    custom_composition: composition,
    reminder_times: reminders.times,
    reminders_enabled: reminders.enabled,
  }
  if (!blank(input.start_date)) row.start_date = input.start_date
  return { ok: true, row }
}

const EDITABLE = ['dose_text', 'frequency_code', 'food_relation', 'start_date', 'duration_days', 'prescribed_by', 'reminder_times', 'reminders_enabled']

export function buildPatch(body) {
  const action = body?.action
  if (!['confirm', 'stop', 'edit'].includes(action)) return { ok: false, error: 'Unknown action' }
  if (action === 'stop') return { ok: true, patch: { status: 'stopped' } }

  const patch = {}
  for (const key of EDITABLE) if (body[key] !== undefined) patch[key] = body[key]

  if ('frequency_code' in patch) {
    const f = checkFrequency(patch.frequency_code)
    if (!f.ok) return { ok: false, error: 'Unrecognised frequency' }
    patch.frequency_code = f.code
    patch.frequency_per_day = f.perDay
  }
  if ('food_relation' in patch && !blank(patch.food_relation) && !FOOD.has(patch.food_relation)) {
    return { ok: false, error: 'Invalid food relation' }
  }
  if ('duration_days' in patch && !blank(patch.duration_days) &&
      !(Number.isInteger(patch.duration_days) && patch.duration_days >= 1 && patch.duration_days <= 3650)) {
    return { ok: false, error: 'Invalid duration' }
  }
  if ('start_date' in patch && !blank(patch.start_date) && !ISO_DATE.test(patch.start_date)) {
    return { ok: false, error: 'Invalid start date' }
  }
  if ('reminder_times' in patch || 'reminders_enabled' in patch) {
    const r = checkReminders(patch.reminder_times, patch.reminders_enabled)
    if (!r.ok) return r
  }

  if (action === 'confirm') patch.status = 'active'
  if (Object.keys(patch).length === 0) return { ok: false, error: 'Nothing to change' }
  return { ok: true, patch }
}
```

- [ ] **Step 4: Implement `dropDuplicateOpenRows` in `review.js`**

Create `src/lib/meds/review.js`:

```js
import { openRowKey } from './medication-input'

/**
 * Review orchestration. Pure: rows and salts are loaded by the caller.
 */

const OPEN = new Set(['pending', 'active'])

/** Splits new rows into those that are new and those whose product is already open. */
export function dropDuplicateOpenRows(newRows, existingRows) {
  const seen = new Set(existingRows.filter(r => OPEN.has(r.status)).map(openRowKey))
  const keep = []
  const duplicates = []
  for (const row of newRows) {
    const key = openRowKey(row)
    if (seen.has(key)) duplicates.push(row)
    else { seen.add(key); keep.push(row) }
  }
  return { keep, duplicates }
}
```

- [ ] **Step 5: Run to verify pass**

Run: `npx vitest run src/lib/meds/medication-input.test.js src/lib/meds/review.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/lib/meds/medication-input.js src/lib/meds/medication-input.test.js src/lib/meds/review.js src/lib/meds/review.test.js
git commit -m "feat: validate medication input and drop duplicate open rows" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 5: Review assembly, tray merge and India date (pure)

**Files:**
- Modify (replace whole file): `src/lib/meds/review.js`
- Modify (replace whole file): `src/lib/meds/review.test.js`
- Create: `src/lib/dates.js`
- Test: `src/lib/dates.test.js`

**Interfaces:**
- Consumes: `openRowKey` (`./medication-input`), `isActive`, `toEngineMed`, `toEngineRule` (`./engine-input`), `checkInteractions` (`./interactions`), `buildSchedule`, `DEFAULT_PREFS` (`./scheduler`).
- Produces:
  - `dropDuplicateOpenRows(newRows, existingRows): { keep, duplicates }` (from Task 4, unchanged)
  - `computeEndDate(startDate: 'YYYY-MM-DD'|null, durationDays: int|null): string|null`
  - `indexSalts(brandSaltRows, saltRows): { saltsByBrand: Map<brandId, EngineSalt[]>, saltsById: Map<id, saltRow> }` where a `brandSaltRow` is `{ brand_id, strength_mg, unit, salts: { id, name, max_daily_mg } }` and a `saltRow` is `{ id, name, max_daily_mg }`
  - `saltsForRow(row, { saltsByBrand, saltsById }): EngineSalt[]`
  - `mergeTray(existingRows, trayRows): { rows, duplicates }` — existing rows plus the tray rows that are not already open
  - `assembleReview({ rows, saltsByBrand, saltsById, rules }, today, prefs?): { findings, schedule, notCounted, checked }` where `notCounted = [{ id, name, reason: 'pending'|'unresolved' }]` and `checked` is the number of active medicines that were checked
  - `todayInIndia(now?: Date): 'YYYY-MM-DD'` (in `src/lib/dates.js`)

- [ ] **Step 1: Write the failing tests**

Replace `src/lib/meds/review.test.js` with:

```js
import { describe, it, expect } from 'vitest'
import {
  dropDuplicateOpenRows, computeEndDate, indexSalts, saltsForRow, mergeTray, assembleReview,
} from './review'

describe('dropDuplicateOpenRows', () => {
  const existing = [
    { brand_id: 'b1', raw_name: 'Dolo 650', status: 'active' },
    { brand_id: null, raw_name: 'Mystery Pill', status: 'pending' },
    { brand_id: 'b2', raw_name: 'Old', status: 'stopped' },
  ]

  it('drops a row whose product is already open for the patient', () => {
    const { keep, duplicates } = dropDuplicateOpenRows(
      [{ brand_id: 'b1', raw_name: 'Dolo-650' }, { brand_id: 'b3', raw_name: 'Combiflam' }], existing)
    expect(keep.map(r => r.brand_id)).toEqual(['b3'])
    expect(duplicates.map(r => r.brand_id)).toEqual(['b1'])
  })

  it('matches unresolved rows by lower-cased name', () => {
    const { keep } = dropDuplicateOpenRows([{ brand_id: null, raw_name: 'MYSTERY PILL' }], existing)
    expect(keep).toEqual([])
  })

  it('does not treat a stopped row as open', () => {
    const { keep } = dropDuplicateOpenRows([{ brand_id: 'b2', raw_name: 'Old' }], existing)
    expect(keep).toHaveLength(1)
  })

  it('collapses repeats inside the new batch itself', () => {
    const { keep, duplicates } = dropDuplicateOpenRows(
      [{ brand_id: 'b9', raw_name: 'A' }, { brand_id: 'b9', raw_name: 'A again' }], [])
    expect(keep).toHaveLength(1)
    expect(duplicates).toHaveLength(1)
  })
})

describe('computeEndDate', () => {
  it('adds the duration to the start date', () => {
    expect(computeEndDate('2026-10-07', 5)).toBe('2026-10-12')
    expect(computeEndDate('2026-12-30', 5)).toBe('2027-01-04')
  })
  it('is null without a start or a whole-number duration', () => {
    expect(computeEndDate(null, 5)).toBeNull()
    expect(computeEndDate('2026-10-07', null)).toBeNull()
    expect(computeEndDate('not-a-date', 5)).toBeNull()
  })
})

const brandSalts = [
  { brand_id: 'b-dolo', strength_mg: '650', unit: 'mg', salts: { id: 's-para', name: 'paracetamol', max_daily_mg: '3000' } },
  { brand_id: 'b-combi', strength_mg: '325', unit: 'mg', salts: { id: 's-para', name: 'paracetamol', max_daily_mg: '3000' } },
  { brand_id: 'b-combi', strength_mg: '400', unit: 'mg', salts: { id: 's-ibu', name: 'ibuprofen', max_daily_mg: null } },
]
const idx = indexSalts(brandSalts, [{ id: 's-para', name: 'paracetamol', max_daily_mg: '3000' }])
const row = over => ({
  id: 'm1', raw_name: 'Dolo 650', brand_id: 'b-dolo', resolution_source: 'cdci', resolution_confidence: 0.95,
  frequency_code: 'BD', frequency_per_day: 2, food_relation: null, dose_text: null,
  status: 'active', end_date: null, custom_composition: null, ...over,
})
const review = (rows, rules = [], today = '2026-10-07') => assembleReview({ rows, ...idx, rules }, today)

describe('indexSalts / saltsForRow', () => {
  it('groups salts per brand with numeric strengths and ceilings', () => {
    expect(idx.saltsByBrand.get('b-combi')).toEqual([
      { saltId: 's-para', name: 'paracetamol', strengthMg: 325, maxDailyMg: 3000 },
      { saltId: 's-ibu', name: 'ibuprofen', strengthMg: 400, maxDailyMg: null },
    ])
  })
  it('reads a brand-less row from its custom composition', () => {
    const r = row({ brand_id: null, custom_composition: [{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }] })
    expect(saltsForRow(r, idx)).toEqual([{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }])
  })
  it('skips a custom salt it cannot find', () => {
    const r = row({ brand_id: null, custom_composition: [{ salt_id: 's-gone', strength_mg: 5, unit: 'mg' }] })
    expect(saltsForRow(r, idx)).toEqual([])
  })
})

describe('assembleReview', () => {
  it('finds a duplicate salt across different brands', () => {
    const { findings } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi' })])
    const dup = findings.find(f => f.type === 'duplicate_salt')
    expect(dup.salts).toEqual(['paracetamol'])
    expect(dup.medications.sort()).toEqual(['Combiflam', 'Dolo 650'])
    // 650*2 + 325*2 = 1950, under the 3000 ceiling
    expect(dup.severity).toBe('moderate')
  })

  it('counts a brand-less typed salt in the duplicate check', () => {
    const typed = row({
      id: 'm3', raw_name: 'paracetamol 500 mg', brand_id: null, resolution_source: 'user_confirmed',
      resolution_confidence: 1, custom_composition: [{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }],
    })
    const { findings } = review([row(), typed])
    expect(findings.some(f => f.type === 'duplicate_salt')).toBe(true)
  })

  it('leaves pending rows out of the checks and lists them as not counted', () => {
    const { findings, notCounted } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'pending' })])
    expect(findings.some(f => f.type === 'duplicate_salt')).toBe(false)
    expect(notCounted).toEqual([{ id: 'm2', name: 'Combiflam', reason: 'pending' }])
  })

  it('leaves out stopped rows and courses that have ended', () => {
    const { findings } = review([
      row(),
      row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'stopped' }),
      row({ id: 'm3', raw_name: 'Dolo again', brand_id: 'b-dolo', end_date: '2026-10-06' }),
    ])
    expect(findings.some(f => f.type === 'duplicate_salt')).toBe(false)
  })

  it('lists an unresolved active medicine as not counted and reports it as unverified input', () => {
    const { findings, notCounted } = review([
      row({ id: 'm9', raw_name: 'squiggle', brand_id: null, resolution_source: 'unresolved', resolution_confidence: 0 }),
    ])
    expect(notCounted).toEqual([{ id: 'm9', name: 'squiggle', reason: 'unresolved' }])
    expect(findings.some(f => f.type === 'unverified_input')).toBe(true)
  })

  it('builds a schedule from the active rows only', () => {
    const { schedule } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'pending' })])
    expect(schedule.doses.map(d => d.medication)).toEqual(['Dolo 650', 'Dolo 650'])
  })

  it('returns empty results for a patient with no medicines', () => {
    expect(review([])).toEqual({
      findings: [], schedule: { doses: [], asNeeded: [], conflicts: [] }, notCounted: [], checked: 0,
    })
  })

  it('reports how many medicines were checked', () => {
    const { checked } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi' }), row({ id: 'm3', brand_id: 'b-dolo', status: 'pending' })])
    expect(checked).toBe(2)
  })
})

describe('mergeTray', () => {
  const existing = [row()]
  it('appends tray rows and reports ones already open', () => {
    const tray = [
      { id: 'tray-0', raw_name: 'Dolo 650', brand_id: 'b-dolo', status: 'active' },
      { id: 'tray-1', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'active' },
    ]
    const { rows, duplicates } = mergeTray(existing, tray)
    expect(rows.map(r => r.id)).toEqual(['m1', 'tray-1'])
    expect(duplicates.map(r => r.id)).toEqual(['tray-0'])
  })
})
```

Create `src/lib/dates.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { todayInIndia } from './dates'

describe('todayInIndia', () => {
  it('uses the Indian calendar date, not UTC', () => {
    // 20:00 UTC on 7 Oct is 01:30 IST on 8 Oct.
    expect(todayInIndia(new Date('2026-10-07T20:00:00Z'))).toBe('2026-10-08')
    expect(todayInIndia(new Date('2026-10-07T10:00:00Z'))).toBe('2026-10-07')
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/review.test.js src/lib/dates.test.js`
Expected: FAIL (`computeEndDate`, `todayInIndia` etc. are not exported / module not found).

- [ ] **Step 3: Implement**

Replace `src/lib/meds/review.js` with:

```js
import { openRowKey } from './medication-input'
import { isActive, toEngineMed, toEngineRule } from './engine-input'
import { checkInteractions } from './interactions'
import { buildSchedule, DEFAULT_PREFS } from './scheduler'

/**
 * Review orchestration. Pure: rows, salts and rules are loaded by the caller.
 */

const OPEN = new Set(['pending', 'active'])

/** Splits new rows into those that are new and those whose product is already open. */
export function dropDuplicateOpenRows(newRows, existingRows) {
  const seen = new Set(existingRows.filter(r => OPEN.has(r.status)).map(openRowKey))
  const keep = []
  const duplicates = []
  for (const row of newRows) {
    const key = openRowKey(row)
    if (seen.has(key)) duplicates.push(row)
    else { seen.add(key); keep.push(row) }
  }
  return { keep, duplicates }
}

/** Mirrors the generated column `end_date = start_date + duration_days`. */
export function computeEndDate(startDate, durationDays) {
  if (!startDate || !Number.isInteger(durationDays)) return null
  const d = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return null
  d.setUTCDate(d.getUTCDate() + durationDays)
  return d.toISOString().slice(0, 10)
}

const num = v => (v == null ? null : Number(v))

export function indexSalts(brandSaltRows, saltRows) {
  const saltsByBrand = new Map()
  for (const bs of brandSaltRows ?? []) {
    if (!bs.salts) continue
    const list = saltsByBrand.get(bs.brand_id) ?? []
    list.push({
      saltId: bs.salts.id,
      name: bs.salts.name,
      strengthMg: num(bs.strength_mg),
      maxDailyMg: num(bs.salts.max_daily_mg),
    })
    saltsByBrand.set(bs.brand_id, list)
  }
  const saltsById = new Map((saltRows ?? []).map(s => [s.id, s]))
  return { saltsByBrand, saltsById }
}

export function saltsForRow(row, { saltsByBrand, saltsById }) {
  if (row.brand_id) return saltsByBrand.get(row.brand_id) ?? []
  return (row.custom_composition ?? [])
    .map(c => {
      const s = saltsById.get(c.salt_id)
      return s
        ? { saltId: s.id, name: s.name, strengthMg: num(c.strength_mg), maxDailyMg: num(s.max_daily_mg) }
        : null
    })
    .filter(Boolean)
}

/** Existing rows plus the tray rows that are not already open for the patient. */
export function mergeTray(existingRows, trayRows) {
  const { keep, duplicates } = dropDuplicateOpenRows(trayRows, existingRows)
  return { rows: [...existingRows, ...keep], duplicates }
}

export function assembleReview({ rows, saltsByBrand, saltsById, rules }, today, prefs = DEFAULT_PREFS) {
  const index = { saltsByBrand, saltsById }
  const active = rows
    .filter(r => isActive(r, today))
    .map(r => toEngineMed(r, saltsForRow(r, index)))
  const engineRules = (rules ?? []).map(toEngineRule)

  const notCounted = [
    ...rows.filter(r => r.status === 'pending').map(r => ({ id: r.id, name: r.raw_name, reason: 'pending' })),
    ...active.filter(m => m.resolutionSource === 'unresolved').map(m => ({ id: m.id, name: m.rawName, reason: 'unresolved' })),
  ]

  return {
    findings: checkInteractions(active, engineRules),
    schedule: buildSchedule(active, engineRules, prefs),
    notCounted,
    checked: active.length,
  }
}
```

Create `src/lib/dates.js`:

```js
/** Today's calendar date in India ('YYYY-MM-DD'). Vercel runs in UTC, which is a day behind IST for 5.5 hours. */
export function todayInIndia(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/lib/meds/review.test.js src/lib/dates.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/review.js src/lib/meds/review.test.js src/lib/dates.js src/lib/dates.test.js
git commit -m "feat: review assembly, tray merge and India date helper" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 6: API plumbing — auth, Groq helpers, DB-backed resolver deps, data loader

**Files:**
- Create: `src/lib/api-auth.js`, `src/lib/api-auth.test.js`
- Create: `src/lib/groq-models.js`, `src/lib/groq-errors.js`, `src/lib/groq-errors.test.js`
- Create: `src/lib/meds/db-deps.js`, `src/lib/meds/db-deps.test.js`
- Create: `src/lib/meds/review-data.js`
- Modify: `src/app/api/process-document/route.js` (import the moved constants and `extractionError`)
- Modify: `src/lib/meds/medication-input.js` (export `isUuid`)

**Interfaces:**
- Consumes: `indexSalts` (Task 5), `resolveBrand` deps contract from `salt-resolver.js` (`findExact(normalized)`, `findSimilar(normalized)`, `resolveWithLLM(rawName)`, `cacheBrand(name, normalized, salts)`).
- Produces:
  - `authenticate(request): Promise<{ user, client, token } | null>` — `client` is a Supabase client that carries the caller's JWT
  - `ownsPatient(client, patientId): Promise<boolean>`
  - `isUuid(v): boolean` (from `medication-input.js`)
  - `TEXT_MODEL`, `VISION_MODEL` (`groq-models.js`)
  - `extractionError(err, tag?): { body: { error }, status }` (`groq-errors.js`)
  - `toBrand(row): Brand` and `makeDbDeps(client): deps` (`db-deps.js`) where `Brand = { id, name, normalizedName, manufacturer, source, confidence, salts: [{ saltId, name, strengthMg, unit, maxDailyMg }] }`
  - `loadMedData(client, patientId, opts?: { statuses?, extraRows? }): Promise<{ rows, saltsByBrand, saltsById, rules }>`
  - `loadBatchLookups(client, items): Promise<{ brandsById: Map, knownSaltIds: Set }>`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/api-auth.test.js`:

```js
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }))
import { createClient } from '@supabase/supabase-js'
import { authenticate, ownsPatient } from './api-auth'

const req = authorization => ({ headers: { get: name => (name === 'authorization' ? authorization : null) } })

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon')
  createClient.mockReset()
})

describe('authenticate', () => {
  it('returns null without a bearer token and never calls Supabase', async () => {
    expect(await authenticate(req(null))).toBeNull()
    expect(await authenticate(req('Basic abc'))).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('returns null when the token is rejected', async () => {
    createClient.mockReturnValue({ auth: { getUser: async () => ({ data: { user: null }, error: { message: 'bad' } }) } })
    expect(await authenticate(req('Bearer nope'))).toBeNull()
  })

  it('returns the user and a client that carries the caller JWT', async () => {
    const user = { id: 'u1' }
    createClient
      .mockReturnValueOnce({ auth: { getUser: async () => ({ data: { user }, error: null }) } })
      .mockReturnValueOnce({ tag: 'user-client' })
    const auth = await authenticate(req('Bearer good-token'))
    expect(auth.user).toBe(user)
    expect(auth.client).toEqual({ tag: 'user-client' })
    expect(createClient.mock.calls[1][2]).toEqual({ global: { headers: { Authorization: 'Bearer good-token' } } })
  })
})

describe('ownsPatient', () => {
  const clientFor = data => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error: null }) }) }) }),
  })
  it('is true when RLS lets the caller see the patient', async () => {
    expect(await ownsPatient(clientFor({ id: 'p1' }), '00000000-0000-0000-0000-0000000000a1')).toBe(true)
  })
  it('is false when the patient is not visible, and for a non-uuid id', async () => {
    expect(await ownsPatient(clientFor(null), '00000000-0000-0000-0000-0000000000a1')).toBe(false)
    expect(await ownsPatient(clientFor({ id: 'p1' }), 'not-a-uuid')).toBe(false)
  })
})
```

Create `src/lib/groq-errors.test.js`:

```js
import { describe, it, expect, vi } from 'vitest'
import { extractionError } from './groq-errors'

describe('extractionError', () => {
  it('turns a rate limit into a wait-and-retry message', () => {
    const r = extractionError({ status: 429, message: 'rate limit' })
    expect(r.status).toBe(429)
    expect(r.body.error).toMatch(/busy/i)
  })
  it('treats a retired model as a temporary outage, not the user\'s fault', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = extractionError({ status: 404, message: 'The model x does not exist or you do not have access' })
    expect(r.status).toBe(503)
    expect(r.body.error).toMatch(/temporarily unavailable/i)
  })
  it('falls back to a 422 carrying the message', () => {
    const r = extractionError(new Error('weird'))
    expect(r.status).toBe(422)
    expect(r.body.error).toContain('weird')
  })
})
```

Create `src/lib/meds/db-deps.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { toBrand, makeDbDeps } from './db-deps'

const brandRow = {
  id: 'b1', name: 'Dolo 650', normalized_name: 'dolo 650', manufacturer: 'Micro Labs',
  source: 'cdci', confidence: '0.95',
  brand_salts: [{ strength_mg: '650', unit: 'mg', salts: { id: 's1', name: 'paracetamol', max_daily_mg: '3000' } }],
}

describe('toBrand', () => {
  it('maps a joined row into the resolver brand shape with numeric fields', () => {
    expect(toBrand(brandRow)).toEqual({
      id: 'b1', name: 'Dolo 650', normalizedName: 'dolo 650', manufacturer: 'Micro Labs',
      source: 'cdci', confidence: 0.95,
      salts: [{ saltId: 's1', name: 'paracetamol', strengthMg: 650, unit: 'mg', maxDailyMg: 3000 }],
    })
  })
  it('keeps unknown strengths and ceilings as null and tolerates no salts', () => {
    const b = toBrand({ ...brandRow, brand_salts: [{ strength_mg: null, unit: 'mg/5ml', salts: { id: 's2', name: 'x', max_daily_mg: null } }] })
    expect(b.salts[0]).toMatchObject({ strengthMg: null, maxDailyMg: null, unit: 'mg/5ml' })
    expect(toBrand({ ...brandRow, brand_salts: undefined }).salts).toEqual([])
  })
})

describe('makeDbDeps', () => {
  it('findExact returns the brand, or null when absent', async () => {
    const hit = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: brandRow, error: null }) }) }) }) }
    expect((await makeDbDeps(hit).findExact('dolo 650')).id).toBe('b1')
    const miss = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }
    expect(await makeDbDeps(miss).findExact('nope')).toBeNull()
  })

  it('findExact throws on a database error so the resolver degrades to unresolved', async () => {
    const bad = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'boom' } }) }) }) }) }
    await expect(makeDbDeps(bad).findExact('x')).rejects.toThrow('boom')
  })

  it('findSimilar returns candidates with their salts and numeric similarity', async () => {
    const client = {
      rpc: async () => ({ data: [{ id: 'b1', name: 'Dolo 650', normalized_name: 'dolo 650', manufacturer: 'Micro Labs', source: 'cdci', confidence: '0.95', similarity: 0.64 }], error: null }),
      from: () => ({ select: () => ({ in: async () => ({ data: [{ brand_id: 'b1', strength_mg: '650', unit: 'mg', salts: { id: 's1', name: 'paracetamol', max_daily_mg: '3000' } }], error: null }) }) }),
    }
    const out = await makeDbDeps(client).findSimilar('dolo 65o')
    expect(out).toHaveLength(1)
    expect(out[0].similarity).toBe(0.64)
    expect(out[0].brand.salts[0].name).toBe('paracetamol')
  })

  it('findSimilar returns [] when nothing is close', async () => {
    const client = { rpc: async () => ({ data: [], error: null }), from: () => { throw new Error('should not query salts') } }
    expect(await makeDbDeps(client).findSimilar('zzz')).toEqual([])
  })

  it('never calls an LLM: both LLM deps return null', async () => {
    const d = makeDbDeps({})
    expect(await d.resolveWithLLM('anything')).toBeNull()
    expect(await d.cacheBrand('a', 'a', [])).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/api-auth.test.js src/lib/groq-errors.test.js src/lib/meds/db-deps.test.js`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement the small modules**

Add to the top of `src/lib/meds/medication-input.js` (after the imports):

```js
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = v => typeof v === 'string' && UUID.test(v)
```

Create `src/lib/api-auth.js`:

```js
import { createClient } from '@supabase/supabase-js'
import { isUuid } from '@/lib/meds/medication-input'

/**
 * Verifies the Bearer JWT and returns the user plus a Supabase client that
 * carries that JWT, so every query it makes is filtered by row level security.
 * Returns null when the request is not authenticated.
 */
export async function authenticate(request) {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return null

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  const { data: { user } = {}, error } = await createClient(url, anon).auth.getUser(token)
  if (error || !user) return null

  const client = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } })
  return { user, client, token }
}

/** True when row level security lets the caller see this patient. */
export async function ownsPatient(client, patientId) {
  if (!isUuid(patientId)) return false
  const { data } = await client.from('patients').select('id').eq('id', patientId).maybeSingle()
  return Boolean(data)
}
```

Create `src/lib/groq-models.js`:

```js
// Groq retires models fairly often — when extraction starts failing with
// "The model ... does not exist", check https://api.groq.com/openai/v1/models
// for what is currently served and update these two constants.
//
// TEXT_MODEL is not a reasoning model in practice and returns JSON directly.
// VISION_MODEL is, and spends its whole output budget on reasoning tokens
// unless reasoning is turned off — which surfaces as a confusing
// `json_validate_failed` error with an empty `failed_generation`.
export const TEXT_MODEL = 'openai/gpt-oss-120b'
export const VISION_MODEL = 'qwen/qwen3.8-27b'
```

Create `src/lib/groq-errors.js`:

```js
// Groq errors reach the user as a raw blob otherwise. The free tier allows
// only ~1000 output tokens per minute, so a second request in quick succession
// legitimately fails and the user needs to know to simply wait.
export function extractionError(err, tag = '[groq]') {
  const status = err?.status ?? err?.response?.status
  const message = err?.message ?? String(err)

  if (status === 429 || /rate.?limit|too large for model|tokens per minute/i.test(message)) {
    return {
      body: { error: 'The document reader is busy right now. Please wait a minute and try again.' },
      status: 429,
    }
  }
  if (status === 404 || /does not exist or you do not have access/i.test(message)) {
    // The configured model was retired — the user cannot fix this, so say so
    // plainly rather than blaming their document.
    console.error(`${tag} model unavailable:`, message)
    return {
      body: { error: 'Document processing is temporarily unavailable. Please try again later.' },
      status: 503,
    }
  }
  return { body: { error: `Document extraction failed: ${message}` }, status: 422 }
}
```

Create `src/lib/meds/db-deps.js`:

```js
/**
 * Database-backed dependencies for resolveBrand. No LLM: resolution is
 * exact match, then trigram similarity, then "unresolved". The two LLM deps
 * return null on purpose, so a medicine's salts can only ever come from our
 * catalogue.
 */

const BRAND_SALT_SELECT = 'strength_mg,unit,salts(id,name,max_daily_mg)'
const BRAND_SELECT = `id,name,normalized_name,manufacturer,source,confidence,brand_salts(${BRAND_SALT_SELECT})`

const num = v => (v == null ? null : Number(v))

export function toBrand(row) {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    manufacturer: row.manufacturer ?? null,
    source: row.source,
    confidence: Number(row.confidence),
    salts: (row.brand_salts ?? []).map(bs => ({
      saltId: bs.salts.id,
      name: bs.salts.name,
      strengthMg: num(bs.strength_mg),
      unit: bs.unit,
      maxDailyMg: num(bs.salts.max_daily_mg),
    })),
  }
}

export function makeDbDeps(client) {
  return {
    async findExact(normalized) {
      const { data, error } = await client
        .from('brands').select(BRAND_SELECT).eq('normalized_name', normalized).maybeSingle()
      if (error) throw new Error(error.message)
      return data ? toBrand(data) : null
    },

    async findSimilar(normalized) {
      const { data: matches, error } = await client.rpc('match_brands', { q: normalized, min_sim: 0.45, lim: 5 })
      if (error) throw new Error(error.message)
      if (!matches?.length) return []

      const { data: parts, error: partsError } = await client
        .from('brand_salts')
        .select(`brand_id,${BRAND_SALT_SELECT}`)
        .in('brand_id', matches.map(m => m.id))
      if (partsError) throw new Error(partsError.message)

      return matches.map(m => ({
        similarity: Number(m.similarity),
        brand: toBrand({ ...m, brand_salts: (parts ?? []).filter(p => p.brand_id === m.id) }),
      }))
    },

    resolveWithLLM: async () => null,
    cacheBrand: async () => null,
  }
}
```

Create `src/lib/meds/review-data.js`:

```js
import { indexSalts } from './review'
import { isUuid } from './medication-input'

/**
 * Loads everything the review needs for one patient, using the caller's
 * client so row level security applies to the per-user table.
 */

const unique = list => [...new Set(list)]

const BRAND_SALT_SELECT = 'brand_id,strength_mg,unit,salts(id,name,max_daily_mg)'

function check({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export async function loadMedData(client, patientId, { statuses = ['pending', 'active'], extraRows = [] } = {}) {
  const meds = await client
    .from('patient_medications').select('*')
    .eq('patient_id', patientId).in('status', statuses)
    .order('created_at', { ascending: true })
  check(meds, 'medications')
  const rows = meds.data ?? []

  const all = [...rows, ...extraRows]
  const brandIds = unique(all.map(r => r.brand_id).filter(Boolean))
  const customIds = unique(all.flatMap(r => (r.custom_composition ?? []).map(c => c.salt_id)))

  const empty = { data: [], error: null }
  const [brandSalts, customSalts, rules] = await Promise.all([
    brandIds.length ? client.from('brand_salts').select(BRAND_SALT_SELECT).in('brand_id', brandIds) : empty,
    customIds.length ? client.from('salts').select('id,name,max_daily_mg').in('id', customIds) : empty,
    client.from('interaction_rules').select('*'),
  ])
  check(brandSalts, 'brand salts')
  check(customSalts, 'salts')
  check(rules, 'interaction rules')

  return { rows, ...indexSalts(brandSalts.data, customSalts.data), rules: rules.data ?? [] }
}

/** Looks up the brands and salts a batch refers to, so the batch can be validated without trusting the client. */
export async function loadBatchLookups(client, items) {
  const list = Array.isArray(items) ? items : []
  const brandIds = unique(list.map(i => i?.brand_id).filter(isUuid))
  const saltIds = unique(
    list.flatMap(i => (Array.isArray(i?.custom_composition) ? i.custom_composition.map(c => c?.salt_id) : [])).filter(isUuid)
  )

  const empty = { data: [], error: null }
  const [brands, salts] = await Promise.all([
    brandIds.length ? client.from('brands').select('id,source,confidence').in('id', brandIds) : empty,
    saltIds.length ? client.from('salts').select('id').in('id', saltIds) : empty,
  ])
  check(brands, 'brands')
  check(salts, 'salts')

  return {
    brandsById: new Map((brands.data ?? []).map(b => [b.id, b])),
    knownSaltIds: new Set((salts.data ?? []).map(s => s.id)),
  }
}
```

- [ ] **Step 4: Point `process-document` at the shared helpers**

In `src/app/api/process-document/route.js`:

1. Add after the existing imports:
```js
import { TEXT_MODEL, VISION_MODEL } from '@/lib/groq-models'
import { extractionError as groqExtractionError } from '@/lib/groq-errors'
```
2. Delete the whole block from `// Groq retires models fairly often` through `const VISION_MODEL = 'qwen/qwen3.8-27b'` (the two constants and their comment).
3. Replace the whole local `function extractionError(err) { … }` (and the three comment lines above it that begin `// Groq errors reach the user`) with:
```js
const extractionError = err => groqExtractionError(err, '[process-document]')
```

- [ ] **Step 5: Run the suite**

Run: `npx vitest run`
Expected: PASS (all previous tests plus Tasks 2–6). Then verify the route still parses: `npx next build` is slow; instead run `node --check` is not valid for ESM-with-aliases, so rely on Task 13's dev-server upload check.

- [ ] **Step 6: Commit**

```bash
git add src/lib/api-auth.js src/lib/api-auth.test.js src/lib/groq-models.js src/lib/groq-errors.js src/lib/groq-errors.test.js src/lib/meds/db-deps.js src/lib/meds/db-deps.test.js src/lib/meds/review-data.js src/lib/meds/medication-input.js src/app/api/process-document/route.js
git commit -m "feat: API plumbing — auth, shared Groq helpers, database resolver deps, data loader" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Batch preparation and the medication, search and review routes

**Files:**
- Modify: `src/lib/meds/medication-input.js` (add `prepareBatch`)
- Create: `src/lib/meds/prepare-batch.test.js`
- Create: `src/lib/meds/suggestions.js`, `src/lib/meds/suggestions.test.js`
- Create: `src/app/api/medicines/search/route.js`
- Create: `src/app/api/patients/[id]/medications/route.js`
- Create: `src/app/api/medications/[id]/route.js`
- Create: `src/app/api/patients/[id]/review/route.js`
- Create: `src/app/api/patients/[id]/review/preview/route.js`

**Interfaces:**
- Consumes: `validateMedication`, `mergeDefaults`, `buildPatch`, `openRowKey`, `isUuid` (Task 4/6); `dropDuplicateOpenRows`, `mergeTray`, `assembleReview`, `computeEndDate`, `saltsForRow` (Task 5); `authenticate`, `ownsPatient` (Task 6); `loadMedData`, `loadBatchLookups` (Task 6); `todayInIndia`; `isActive` (Task 3); `normalizeBrandName` (`./normalize`).
- Produces:
  - `prepareBatch(body, { brandsById, knownSaltIds }): { ok: true, rows } | { ok: false, error, index }` where `body = { medications: Input[], defaults?: { start_date?, duration_days?, prescribed_by? } }`
  - `cleanQuery(raw): string`, `toSuggestion(row): { key, kind: 'brand'|'salt', id, label, detail }`
  - HTTP: `GET /api/medicines/search?q=` → `{ results: Suggestion[] }`; `GET /api/patients/:id/medications` → `{ medications: (row & { salts, active })[] }`; `POST /api/patients/:id/medications` (body above) → `201 { medications }` | `400 { error, index }` | `409 { error, duplicates }`; `PATCH /api/medications/:id` (body per `buildPatch`) → `{ medication }`; `GET /api/patients/:id/review` → `{ findings, schedule, notCounted }`; `POST /api/patients/:id/review/preview` (same body as POST) → `{ findings, schedule, notCounted, duplicates: string[] }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/prepare-batch.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { prepareBatch } from './medication-input'

const B1 = '11111111-1111-4111-8111-111111111111'
const B2 = '22222222-2222-4222-8222-222222222222'
const S1 = '33333333-3333-4333-8333-333333333333'
const lookups = {
  brandsById: new Map([
    [B1, { id: B1, source: 'cdci', confidence: 0.95 }],
    [B2, { id: B2, source: 'seed', confidence: 1 }],
  ]),
  knownSaltIds: new Set([S1]),
}
const item = over => ({ raw_name: 'Dolo 650', resolution: 'brand', brand_id: B1, entry_source: 'manual', frequency_code: 'BD', ...over })

describe('prepareBatch', () => {
  it('validates every row and applies shared defaults without overriding a row', () => {
    const r = prepareBatch({
      medications: [item(), item({ raw_name: 'Combiflam', brand_id: B2, duration_days: 3 })],
      defaults: { start_date: '2026-10-07', duration_days: 5, prescribed_by: 'Dr Rao' },
    }, lookups)
    expect(r.ok).toBe(true)
    expect(r.rows.map(x => x.duration_days)).toEqual([5, 3])
    expect(r.rows.every(x => x.start_date === '2026-10-07' && x.prescribed_by === 'Dr Rao')).toBe(true)
  })

  it('is all-or-nothing: one bad row rejects the batch and names its index', () => {
    const r = prepareBatch({ medications: [item(), item({ raw_name: 'Combiflam', brand_id: B2, frequency_code: 'whenever' })] }, lookups)
    expect(r).toEqual({ ok: false, error: 'Unrecognised frequency', index: 1 })
  })

  it('rejects a brand id that does not exist (forged or stale)', () => {
    const r = prepareBatch({ medications: [item({ brand_id: '99999999-9999-4999-8999-999999999999' })] }, lookups)
    expect(r).toEqual({ ok: false, error: 'Unknown brand', index: 0 })
  })

  it('rejects a composition naming a salt we do not hold', () => {
    const r = prepareBatch({ medications: [{
      raw_name: 'x', resolution: 'strip_printed', entry_source: 'strip',
      custom_composition: [{ salt_id: '99999999-9999-4999-8999-999999999999', strength_mg: 5, unit: 'mg' }],
    }] }, lookups)
    expect(r).toEqual({ ok: false, error: 'Unknown salt', index: 0 })
  })

  it('accepts a composition of known salts', () => {
    const r = prepareBatch({ medications: [{
      raw_name: 'paracetamol 500 mg', resolution: 'user_confirmed', entry_source: 'manual',
      custom_composition: [{ salt_id: S1, strength_mg: 500, unit: 'mg' }],
    }] }, lookups)
    expect(r.ok).toBe(true)
  })

  it('rejects the same product twice in one batch', () => {
    const r = prepareBatch({ medications: [item(), item({ raw_name: 'Dolo 650 again' })] }, lookups)
    expect(r).toEqual({ ok: false, error: 'The same medicine appears twice in this batch', index: 1 })
  })

  it('rejects an empty, oversized or malformed batch', () => {
    expect(prepareBatch({ medications: [] }, lookups).ok).toBe(false)
    expect(prepareBatch({ medications: Array.from({ length: 21 }, (_, i) => item({ raw_name: `m${i}`, resolution: 'unresolved', brand_id: undefined })) }, lookups).ok).toBe(false)
    expect(prepareBatch({}, lookups).ok).toBe(false)
    expect(prepareBatch({ medications: [null] }, lookups).ok).toBe(false)
  })
})
```

Create `src/lib/meds/suggestions.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { cleanQuery, toSuggestion } from './suggestions'

describe('cleanQuery', () => {
  it('normalises like the resolver and strips wildcard characters', () => {
    expect(cleanQuery('Tab. Dolo-650')).toBe('dolo 650')
    expect(cleanQuery("dolo%_'; xyz")).toBe('dolo xyz')
  })
  it('returns an empty string for non-strings and caps the length', () => {
    expect(cleanQuery(null)).toBe('')
    expect(cleanQuery('a'.repeat(200)).length).toBe(60)
  })
})

describe('toSuggestion', () => {
  it('shapes a brand row', () => {
    expect(toSuggestion({ kind: 'brand', id: 'b1', label: 'Dolo 650', detail: 'paracetamol 650 mg · Micro Labs', rank: 1.2 }))
      .toEqual({ key: 'brand:b1', kind: 'brand', id: 'b1', label: 'Dolo 650', detail: 'paracetamol 650 mg · Micro Labs' })
  })
  it('shapes a salt row as a generic', () => {
    expect(toSuggestion({ kind: 'salt', id: 's1', label: 'paracetamol', detail: 'generic', rank: 1 }))
      .toEqual({ key: 'salt:s1', kind: 'salt', id: 's1', label: 'paracetamol', detail: 'generic' })
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/prepare-batch.test.js src/lib/meds/suggestions.test.js`
Expected: FAIL (`prepareBatch` / `suggestions` missing).

- [ ] **Step 3: Implement the pure parts**

Append to `src/lib/meds/medication-input.js`:

```js
const MAX_BATCH = 20

/**
 * Validates a whole batch against what the database says about the referenced
 * brands and salts. All or nothing: the first bad row rejects the batch.
 */
export function prepareBatch(body, { brandsById, knownSaltIds }) {
  const items = body?.medications
  if (!Array.isArray(items) || items.length === 0) return { ok: false, error: 'No medicines to save', index: null }
  if (items.length > MAX_BATCH) return { ok: false, error: `At most ${MAX_BATCH} medicines at a time`, index: null }

  const rows = []
  const seen = new Set()

  for (let index = 0; index < items.length; index++) {
    if (!items[index] || typeof items[index] !== 'object') return { ok: false, error: 'Invalid medicine', index }

    const merged = mergeDefaults(items[index], body.defaults)
    const brand = isUuid(merged.brand_id) ? brandsById.get(merged.brand_id) ?? null : null
    const checked = validateMedication(merged, brand)
    if (!checked.ok) return { ok: false, error: checked.error, index }

    for (const c of checked.row.custom_composition ?? []) {
      if (!knownSaltIds.has(c.salt_id)) return { ok: false, error: 'Unknown salt', index }
    }

    const key = openRowKey(checked.row)
    if (seen.has(key)) return { ok: false, error: 'The same medicine appears twice in this batch', index }
    seen.add(key)
    rows.push(checked.row)
  }

  return { ok: true, rows }
}
```

Create `src/lib/meds/suggestions.js`:

```js
import { normalizeBrandName } from './normalize'

/** The search string sent to the database: same normaliser as the resolver, no wildcard characters. */
export function cleanQuery(raw) {
  if (typeof raw !== 'string') return ''
  return normalizeBrandName(raw).normalized.slice(0, 60)
}

export function toSuggestion(row) {
  return { key: `${row.kind}:${row.id}`, kind: row.kind, id: row.id, label: row.label, detail: row.detail ?? null }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/lib/meds/prepare-batch.test.js src/lib/meds/suggestions.test.js`
Expected: PASS.

- [ ] **Step 5: Write the routes**

Create `src/app/api/medicines/search/route.js`:

```js
import { NextResponse } from 'next/server'
import { authenticate } from '@/lib/api-auth'
import { cleanQuery, toSuggestion } from '@/lib/meds/suggestions'

export const runtime = 'nodejs'

export async function GET(request) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const q = cleanQuery(new URL(request.url).searchParams.get('q'))
  if (q.length < 2) return NextResponse.json({ results: [] })

  const { data, error } = await auth.client.rpc('search_medicines', { q, lim: 8 })
  if (error) {
    console.error('[medicines/search]', error.message)
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }
  return NextResponse.json({ results: (data ?? []).map(toSuggestion) })
}
```

Create `src/app/api/patients/[id]/medications/route.js`:

```js
import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { loadMedData, loadBatchLookups } from '@/lib/meds/review-data'
import { prepareBatch } from '@/lib/meds/medication-input'
import { dropDuplicateOpenRows, saltsForRow } from '@/lib/meds/review'
import { isActive } from '@/lib/meds/engine-input'
import { todayInIndia } from '@/lib/dates'

export const runtime = 'nodejs'

async function guard(request, params) {
  const auth = await authenticate(request)
  if (!auth) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!(await ownsPatient(auth.client, params.id))) {
    return { response: NextResponse.json({ error: 'Patient not found' }, { status: 404 }) }
  }
  return { auth }
}

export async function GET(request, { params }) {
  const { auth, response } = await guard(request, params)
  if (response) return response

  try {
    const data = await loadMedData(auth.client, params.id, { statuses: ['pending', 'active', 'completed', 'stopped'] })
    const today = todayInIndia()
    const medications = data.rows.map(r => ({ ...r, salts: saltsForRow(r, data), active: isActive(r, today) }))
    return NextResponse.json({ medications })
  } catch (err) {
    console.error('[medications GET]', err.message)
    return NextResponse.json({ error: 'Could not load medicines' }, { status: 500 })
  }
}

export async function POST(request, { params }) {
  const { auth, response } = await guard(request, params)
  if (response) return response

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const lookups = await loadBatchLookups(auth.client, body?.medications)
    const prepared = prepareBatch(body, lookups)
    if (!prepared.ok) return NextResponse.json({ error: prepared.error, index: prepared.index }, { status: 400 })

    const open = await auth.client
      .from('patient_medications').select('brand_id,raw_name,status')
      .eq('patient_id', params.id).in('status', ['pending', 'active'])
    if (open.error) throw new Error(open.error.message)

    const { duplicates } = dropDuplicateOpenRows(prepared.rows, open.data ?? [])
    if (duplicates.length > 0) {
      const names = duplicates.map(d => d.raw_name)
      return NextResponse.json({ error: `Already in this patient's list: ${names.join(', ')}`, duplicates: names }, { status: 409 })
    }

    const { data, error } = await auth.client
      .from('patient_medications')
      .insert(prepared.rows.map(r => ({ ...r, user_id: auth.user.id, patient_id: params.id })))
      .select()
    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'One of these medicines was just added. Refresh and try again.' }, { status: 409 })
      }
      throw new Error(error.message)
    }
    return NextResponse.json({ medications: data }, { status: 201 })
  } catch (err) {
    console.error('[medications POST]', err.message)
    return NextResponse.json({ error: 'Could not save medicines' }, { status: 500 })
  }
}
```

Create `src/app/api/medications/[id]/route.js`:

```js
import { NextResponse } from 'next/server'
import { authenticate } from '@/lib/api-auth'
import { buildPatch, isUuid } from '@/lib/meds/medication-input'

export const runtime = 'nodejs'

export async function PATCH(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isUuid(params.id)) return NextResponse.json({ error: 'Medicine not found' }, { status: 404 })

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const built = buildPatch(body)
  if (!built.ok) return NextResponse.json({ error: built.error }, { status: 400 })

  const { data, error } = await auth.client
    .from('patient_medications').update(built.patch).eq('id', params.id).select().maybeSingle()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'This medicine is already on the active list.' }, { status: 409 })
    }
    console.error('[medications PATCH]', error.message)
    return NextResponse.json({ error: 'Could not update the medicine' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Medicine not found' }, { status: 404 })
  return NextResponse.json({ medication: data })
}
```

Create `src/app/api/patients/[id]/review/route.js`:

```js
import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { loadMedData } from '@/lib/meds/review-data'
import { assembleReview } from '@/lib/meds/review'
import { todayInIndia } from '@/lib/dates'

export const runtime = 'nodejs'

export async function GET(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!(await ownsPatient(auth.client, params.id))) {
    return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
  }

  try {
    const data = await loadMedData(auth.client, params.id)
    return NextResponse.json(assembleReview(data, todayInIndia()))
  } catch (err) {
    console.error('[review GET]', err.message)
    return NextResponse.json({ error: 'Could not run the review' }, { status: 500 })
  }
}
```

Create `src/app/api/patients/[id]/review/preview/route.js`:

```js
import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { loadMedData, loadBatchLookups } from '@/lib/meds/review-data'
import { prepareBatch } from '@/lib/meds/medication-input'
import { assembleReview, mergeTray, computeEndDate } from '@/lib/meds/review'
import { todayInIndia } from '@/lib/dates'

export const runtime = 'nodejs'

/** Findings for unsaved tray rows plus the patient's existing medicines. Writes nothing. */
export async function POST(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!(await ownsPatient(auth.client, params.id))) {
    return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const prepared = prepareBatch(body, await loadBatchLookups(auth.client, body?.medications))
    if (!prepared.ok) return NextResponse.json({ error: prepared.error, index: prepared.index }, { status: 400 })

    const today = todayInIndia()
    const tray = prepared.rows.map((r, i) => {
      const start = r.start_date ?? today
      return { ...r, id: `tray-${i}`, start_date: start, end_date: computeEndDate(start, r.duration_days) }
    })

    const data = await loadMedData(auth.client, params.id, { extraRows: tray })
    const { rows, duplicates } = mergeTray(data.rows, tray)
    return NextResponse.json({
      ...assembleReview({ ...data, rows }, today),
      duplicates: duplicates.map(d => d.raw_name),
    })
  } catch (err) {
    console.error('[review preview]', err.message)
    return NextResponse.json({ error: 'Could not run the preview' }, { status: 500 })
  }
}
```

- [ ] **Step 6: Run the suite and a build-level syntax check**

Run: `npx vitest run`
Expected: PASS.

Run: `npx next lint` is not configured; instead start the dev server once (`npm run dev`) and request `http://localhost:3000/api/medicines/search?q=dolo` without a token.
Expected: `401 {"error":"Unauthorized"}` (proves the route module compiles and the auth guard runs). Stop the server.

- [ ] **Step 7: Commit**

```bash
git add src/lib/meds/medication-input.js src/lib/meds/prepare-batch.test.js src/lib/meds/suggestions.js src/lib/meds/suggestions.test.js src/app/api/medicines src/app/api/medications "src/app/api/patients"
git commit -m "feat: medication, search, review and preview API routes" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Strip reading and the scan route

**Files:**
- Create: `src/lib/meds/strip-read.js`, `src/lib/meds/strip-read.test.js`
- Create: `src/app/api/patients/[id]/medications/scan/route.js`
- Modify: `docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md` (strip photo storage deferred)

**Interfaces:**
- Consumes: `printedSaltName`, `lookupName`, `verifyStrip` (Task 2); `resolveBrand` (`@/lib/meds/salt-resolver`); `makeDbDeps` (Task 6); `authenticate`, `ownsPatient`; `groq` (`@/lib/groq`); `VISION_MODEL`; `extractionError`.
- Produces:
  - `STRIP_PROMPT: string`
  - `parsePrinted(json): { brandName, strengthText, manufacturer, expiry, composition: [{ salt, strength, unit }] }`
  - HTTP: `POST /api/patients/:id/medications/scan` (multipart field `file`) → `{ printed, verification }` where `verification` is the `verifyStrip` result; `400` for a missing/unsupported/oversized file.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/strip-read.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { parsePrinted, STRIP_PROMPT } from './strip-read'

describe('parsePrinted', () => {
  it('maps the model JSON into the printed shape', () => {
    const p = parsePrinted({
      brand_name: ' Dolo 650 ', strength_text: '650 mg', manufacturer: 'Micro Labs', expiry: '08/2027',
      composition: [{ salt: 'Paracetamol IP', strength: 650, unit: 'MG' }],
    })
    expect(p).toEqual({
      brandName: 'Dolo 650', strengthText: '650 mg', manufacturer: 'Micro Labs', expiry: '08/2027',
      composition: [{ salt: 'Paracetamol IP', strength: 650, unit: 'mg' }],
    })
  })

  it('accepts numeric strings and drops rows without a salt name', () => {
    const p = parsePrinted({ composition: [
      { salt: 'Ibuprofen', strength: '400', unit: 'mg' },
      { salt: '', strength: 5, unit: 'mg' },
      { strength: 5, unit: 'mg' },
      null,
    ] })
    expect(p.composition).toEqual([{ salt: 'Ibuprofen', strength: 400, unit: 'mg' }])
  })

  it('turns unreadable fields into null and a missing composition into []', () => {
    expect(parsePrinted({ brand_name: null, composition: null })).toEqual({
      brandName: null, strengthText: null, manufacturer: null, expiry: null, composition: [],
    })
    expect(parsePrinted(null).composition).toEqual([])
    expect(parsePrinted('garbage').brandName).toBeNull()
  })

  it('keeps an unreadable strength as null instead of guessing', () => {
    const p = parsePrinted({ composition: [{ salt: 'Zinc', strength: 'forty', unit: 'mg' }] })
    expect(p.composition).toEqual([{ salt: 'Zinc', strength: null, unit: 'mg' }])
  })

  it('caps the composition length', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ salt: `s${i}`, strength: 1, unit: 'mg' }))
    expect(parsePrinted({ composition: many }).composition).toHaveLength(12)
  })
})

describe('STRIP_PROMPT', () => {
  it('forbids filling gaps from knowledge', () => {
    expect(STRIP_PROMPT).toMatch(/never complete|do not guess|never guess/i)
    expect(STRIP_PROMPT).toMatch(/null/)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/strip-read.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

Create `src/lib/meds/strip-read.js`:

```js
/**
 * The vision prompt for medicine strips and the parser for its answer. Pure.
 * The model is only a transcriber: anything it cannot read must come back null,
 * because a composition completed from "what this brand usually contains" would
 * defeat the purpose of verifying against the database.
 */

export const STRIP_PROMPT = `You are reading a photograph of a medicine strip, blister pack, bottle or carton label.
Return ONLY valid JSON with this exact shape:

{
  "brand_name": string | null,
  "strength_text": string | null,
  "manufacturer": string | null,
  "expiry": string | null,
  "composition": [{ "salt": string, "strength": number | null, "unit": string | null }]
}

Rules:
- Transcribe only what is printed and clearly legible. Use null for anything you cannot read.
- "composition" lists the active ingredients printed on the label (for example "Each uncoated tablet contains: Paracetamol IP 650 mg"), one entry per ingredient. If no composition is printed, return [].
- Never complete, correct or guess an ingredient or a strength from your own knowledge of the brand. Do not guess.
- "strength" is the number only; "unit" is exactly as printed (mg, g, mcg, ml, IU, %).
- If the image is not a medicine label, return null for every field and [] for composition.`

const MAX_COMPOSITION = 12

const text = v => (typeof v === 'string' && v.trim() ? v.trim() : null)

function number(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim())) return Number(v.trim())
  return null
}

export function parsePrinted(json) {
  const src = json && typeof json === 'object' ? json : {}
  const composition = (Array.isArray(src.composition) ? src.composition : [])
    .filter(c => c && typeof c === 'object' && text(c.salt))
    .slice(0, MAX_COMPOSITION)
    .map(c => ({ salt: text(c.salt), strength: number(c.strength), unit: text(c.unit)?.toLowerCase() ?? null }))

  return {
    brandName: text(src.brand_name),
    strengthText: text(src.strength_text),
    manufacturer: text(src.manufacturer),
    expiry: text(src.expiry),
    composition,
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/lib/meds/strip-read.test.js`
Expected: PASS.

- [ ] **Step 5: Write the scan route**

Create `src/app/api/patients/[id]/medications/scan/route.js`:

```js
import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { groq } from '@/lib/groq'
import { VISION_MODEL } from '@/lib/groq-models'
import { extractionError } from '@/lib/groq-errors'
import { STRIP_PROMPT, parsePrinted } from '@/lib/meds/strip-read'
import { lookupName, printedSaltName, verifyStrip } from '@/lib/meds/strip-verify'
import { resolveBrand } from '@/lib/meds/salt-resolver'
import { makeDbDeps } from '@/lib/meds/db-deps'

export const runtime = 'nodejs'
export const maxDuration = 60

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_BYTES = 4_000_000

const NOT_FOUND = { status: 'unresolved', brand: null, candidate: null, salts: [] }

/** Reads a strip photo and checks it against the catalogue. Saves nothing. */
export async function POST(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!(await ownsPatient(auth.client, params.id))) {
    return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
  }

  let file
  try {
    file = (await request.formData()).get('file')
  } catch {
    return NextResponse.json({ error: 'Invalid multipart form data' }, { status: 400 })
  }
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'Missing file' }, { status: 400 })
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Please use a JPEG, PNG or WebP photo.' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'That photo is too large. Try again with a smaller one.' }, { status: 400 })
  }

  const base64 = Buffer.from(await file.arrayBuffer()).toString('base64')

  let printed
  try {
    const completion = await groq.chat.completions.create({
      model: VISION_MODEL,
      temperature: 0,
      response_format: { type: 'json_object' },
      reasoning_effort: 'none',
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: STRIP_PROMPT },
          { type: 'image_url', image_url: { url: `data:${file.type};base64,${base64}` } },
        ],
      }],
    })
    printed = parsePrinted(JSON.parse(completion.choices[0].message.content.trim()))
  } catch (err) {
    const { body, status } = extractionError(err, '[scan]')
    return NextResponse.json(body, { status })
  }

  try {
    const dbMatch = printed.brandName
      ? await resolveBrand(lookupName(printed), makeDbDeps(auth.client))
      : NOT_FOUND

    // Salts we hold, keyed by the canonical name the printed text maps to.
    const names = [...new Set(printed.composition.map(c => printedSaltName(c.salt)).filter(Boolean))]
    const knownSalts = new Map()
    if (names.length > 0) {
      const { data, error } = await auth.client.from('salts').select('id,name,max_daily_mg').in('name', names)
      if (error) throw new Error(error.message)
      for (const s of data ?? []) {
        knownSalts.set(s.name, { saltId: s.id, name: s.name, maxDailyMg: s.max_daily_mg == null ? null : Number(s.max_daily_mg) })
      }
    }

    return NextResponse.json({ printed, verification: verifyStrip(printed, dbMatch, knownSalts) })
  } catch (err) {
    console.error('[scan] verification failed:', err.message)
    return NextResponse.json({ error: 'Could not check this medicine against the database. Please try again.' }, { status: 500 })
  }
}
```

- [ ] **Step 6: Record the photo-storage deferral in the spec**

In `docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md`, replace the sentence in §6 "Strip photos use the existing `medical-docs` bucket at `{user_id}/{patient_id}/strips/{medication_id}`." with: "`strip_photo_path` is added to the table but unused in this milestone: photos are shown on the confirmation card from the browser and are not stored. Storing them needs a multipart save route and is deferred."

- [ ] **Step 7: Run the suite, then commit**

Run: `npx vitest run`
Expected: PASS.

```bash
git add src/lib/meds/strip-read.js src/lib/meds/strip-read.test.js "src/app/api/patients/[id]/medications/scan/route.js" docs/superpowers/specs/2026-10-07-medication-m4-m5-design.md
git commit -m "feat: strip photo reading and verification route" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

### Task 9: Client drafts and browser helpers

**Files:**
- Create: `src/lib/meds/drafts.js`, `src/lib/meds/drafts.test.js`
- Create: `src/lib/image-resize.js`, `src/lib/image-resize.test.js`
- Create: `src/lib/meds-client.js`

**Interfaces:**
- Consumes: `parseFrequency` (`./frequency`); the `{ printed, verification }` scan response (Task 8).
- Produces (`drafts.js`, all pure):
  - `Draft = { localId, rawName, resolution: 'brand'|'strip_printed'|'user_confirmed'|'unresolved', brandId: string|null, entrySource: 'strip'|'manual', badge, compositionText, customComposition: [{ salt_id, strength_mg, unit }]|null, verification: object|null, notes: string[], doseText, frequencyCode, foodRelation }`
  - `draftFromBrand(suggestion, localId)`, `draftFromSalt(suggestion, strengthMg, localId)`, `addSaltToDraft(draft, suggestion, strengthMg)`, `draftUnresolved(text, localId)`, `draftFromScan(scan, { choice?: 'database'|'printed', localId }): Draft|null`
  - `draftToPayload(draft): object` — one element of the POST `medications` array
  - `describeFrequency(code): { ok: boolean, text: string }`, `describeDifference(diff): string`, `cleanDefaults(raw): object`, `badgeForRow(row): string`, `reminderTimesFor(medId, schedule): string[]`
- Produces (`image-resize.js`): `fitWithin(width, height, maxEdge)`, `resizeImage(file, maxEdge?, quality?): Promise<File>` (browser only)
- Produces (`meds-client.js`, browser only): `authedFetch(path, init?)`, `searchMedicines(q)`, `scanStrip(patientId, file)`, `fetchMedications(patientId)`, `fetchReview(patientId)`, `previewReview(patientId, body)`, `saveMedications(patientId, body)`, `patchMedication(id, body)`. A failed call throws an `Error` whose `message` is the server's user-facing text and which carries `status` and `body`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/drafts.test.js`:

```js
import { describe, it, expect } from 'vitest'
import {
  draftFromBrand, draftFromSalt, addSaltToDraft, draftUnresolved, draftFromScan, draftToPayload,
  describeFrequency, describeDifference, cleanDefaults, badgeForRow, reminderTimesFor,
} from './drafts'

const doloBrand = { id: 'b1', name: 'Dolo 650', salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650 }] }
const printed = { brandName: 'Dolo 650', composition: [{ salt: 'Paracetamol IP', strength: 650, unit: 'mg' }] }
const usable = [{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }]
const scan = (over, p = printed) => ({
  printed: p,
  verification: {
    outcome: 'verified', brand: doloBrand, viaCandidate: false, printedSalts: [], usableSalts: usable,
    excludedSalts: [], differences: [], reason: null, ...over,
  },
})

describe('typed drafts', () => {
  it('builds a brand draft from a suggestion', () => {
    const d = draftFromBrand({ kind: 'brand', id: 'b1', label: 'Dolo 650', detail: 'paracetamol 650 mg · Micro Labs' }, 'd1')
    expect(d).toMatchObject({ localId: 'd1', rawName: 'Dolo 650', resolution: 'brand', brandId: 'b1', entrySource: 'manual', badge: 'brand' })
    expect(d.compositionText).toBe('paracetamol 650 mg · Micro Labs')
  })

  it('builds a generic salt draft and rejects a bad strength', () => {
    const d = draftFromSalt({ kind: 'salt', id: 's1', label: 'paracetamol' }, 500, 'd2')
    expect(d).toMatchObject({ rawName: 'paracetamol 500 mg', resolution: 'user_confirmed', brandId: null, badge: 'generic' })
    expect(d.customComposition).toEqual([{ salt_id: 's1', strength_mg: 500, unit: 'mg' }])
    for (const bad of [0, -1, NaN, '5', null, 100000]) {
      expect(() => draftFromSalt({ kind: 'salt', id: 's1', label: 'x' }, bad, 'd')).toThrow('Enter a strength in mg')
    }
  })

  it('adds a second ingredient to a generic draft but not a repeat', () => {
    const d = draftFromSalt({ kind: 'salt', id: 's1', label: 'paracetamol' }, 500, 'd2')
    const two = addSaltToDraft(d, { kind: 'salt', id: 's2', label: 'ibuprofen' }, 400)
    expect(two.rawName).toBe('paracetamol 500 mg + ibuprofen 400 mg')
    expect(two.customComposition).toHaveLength(2)
    expect(() => addSaltToDraft(two, { kind: 'salt', id: 's2', label: 'ibuprofen' }, 100)).toThrow('already added')
    expect(() => addSaltToDraft(draftFromBrand({ id: 'b', label: 'X', detail: '' }, 'd'), { id: 's', label: 'y' }, 5)).toThrow()
  })

  it('builds an unresolved draft from text and refuses blank text', () => {
    const d = draftUnresolved('  squiggle  ', 'd3')
    expect(d).toMatchObject({ rawName: 'squiggle', resolution: 'unresolved', badge: 'unresolved', brandId: null })
    expect(() => draftUnresolved('   ', 'd')).toThrow()
  })
})

describe('draftFromScan', () => {
  it('builds a verified brand draft and records the outcome', () => {
    const d = draftFromScan(scan({}), { localId: 'd4' })
    expect(d).toMatchObject({ rawName: 'Dolo 650', resolution: 'brand', brandId: 'b1', entrySource: 'strip', badge: 'verified' })
    expect(d.compositionText).toBe('paracetamol 650 mg')
    expect(d.verification.outcome).toBe('verified')
  })

  it('marks a database_only draft and a fuzzy match', () => {
    const d = draftFromScan(scan({ outcome: 'database_only', viaCandidate: true }), { localId: 'd' })
    expect(d.badge).toBe('database_only')
    expect(d.notes[0]).toMatch(/closest brand/i)
  })

  it('defaults a mismatch to the database version, as user_confirmed', () => {
    const d = draftFromScan(scan({ outcome: 'mismatch' }), { localId: 'd' })
    expect(d).toMatchObject({ resolution: 'user_confirmed', brandId: 'b1', badge: 'user_chose_database' })
  })

  it('lets the user choose the printed version of a mismatch', () => {
    const d = draftFromScan(scan({ outcome: 'mismatch' }), { choice: 'printed', localId: 'd' })
    expect(d).toMatchObject({ resolution: 'user_confirmed', brandId: null, badge: 'user_chose_printed' })
    expect(d.customComposition).toEqual([{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }])
  })

  it('refuses the printed version when some printed salts are unknown', () => {
    expect(() => draftFromScan(scan({ outcome: 'mismatch', excludedSalts: ['mysterium'] }), { choice: 'printed', localId: 'd' }))
      .toThrow('cannot be used')
  })

  it('builds a printed_only draft and lists left-out salts', () => {
    const d = draftFromScan(scan({ outcome: 'printed_only', brand: null, excludedSalts: ['mysterium'] },
      { brandName: 'Newbrand', composition: [] }), { localId: 'd' })
    expect(d).toMatchObject({ rawName: 'Newbrand', resolution: 'strip_printed', brandId: null, badge: 'printed_only' })
    expect(d.customComposition).toEqual([{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }])
    expect(d.notes[0]).toContain('mysterium')
  })

  it('falls back to the composition as a name when no brand was read', () => {
    const d = draftFromScan(scan({ outcome: 'printed_only', brand: null }, { brandName: null, composition: [] }), { localId: 'd' })
    expect(d.rawName).toBe('paracetamol 500 mg')
  })

  it('returns null for an unreadable strip', () => {
    expect(draftFromScan(scan({ outcome: 'unreadable', brand: null }), { localId: 'd' })).toBeNull()
  })
})

describe('draftToPayload', () => {
  it('sends only what the server needs and omits blanks', () => {
    const d = { ...draftFromBrand({ kind: 'brand', id: 'b1', label: 'Dolo 650', detail: '' }, 'd'), doseText: ' 1 tablet ', frequencyCode: 'BD', foodRelation: '' }
    expect(draftToPayload(d)).toEqual({
      raw_name: 'Dolo 650', resolution: 'brand', entry_source: 'manual', brand_id: 'b1',
      dose_text: '1 tablet', frequency_code: 'BD',
    })
  })
  it('carries composition and verification, never trust fields', () => {
    const d = draftFromScan(scan({ outcome: 'printed_only', brand: null }, { brandName: 'N', composition: [] }), { localId: 'd' })
    const p = draftToPayload(d)
    expect(p.custom_composition).toHaveLength(1)
    expect(p.verification.outcome).toBe('printed_only')
    expect(p).not.toHaveProperty('resolution_source')
    expect(p).not.toHaveProperty('resolution_confidence')
  })
})

describe('describeFrequency', () => {
  it('describes valid codes', () => {
    expect(describeFrequency('BD')).toEqual({ ok: true, text: 'morning + night' })
    expect(describeFrequency('SOS')).toEqual({ ok: true, text: 'as needed' })
    expect(describeFrequency('HS')).toEqual({ ok: true, text: 'at bedtime' })
  })
  it('treats blank as fine and nonsense as not ok', () => {
    expect(describeFrequency('')).toEqual({ ok: true, text: '' })
    expect(describeFrequency('whenever').ok).toBe(false)
  })
})

describe('describeDifference', () => {
  it('words each kind of difference', () => {
    expect(describeDifference({ name: 'ibuprofen', kind: 'extra', printedMg: 400, dbMg: null })).toMatch(/strip.*not in.*database/i)
    expect(describeDifference({ name: 'paracetamol', kind: 'missing', printedMg: null, dbMg: 650 })).toMatch(/database.*not.*strip/i)
    expect(describeDifference({ name: 'paracetamol', kind: 'strength', printedMg: 500, dbMg: 650 })).toMatch(/500 mg.*650 mg/)
  })
})

describe('cleanDefaults', () => {
  it('keeps filled fields, parses the duration and drops blanks', () => {
    expect(cleanDefaults({ start_date: '2026-10-07', duration_days: '5', prescribed_by: ' Dr Rao ' }))
      .toEqual({ start_date: '2026-10-07', duration_days: 5, prescribed_by: 'Dr Rao' })
    expect(cleanDefaults({ start_date: '', duration_days: '', prescribed_by: '' })).toEqual({})
    expect(cleanDefaults({ duration_days: 'abc' })).toEqual({})
  })
})

describe('badgeForRow', () => {
  it('derives a badge from how the saved row was resolved', () => {
    expect(badgeForRow({ resolution_source: 'unresolved' })).toBe('unresolved')
    expect(badgeForRow({ resolution_source: 'strip_printed' })).toBe('printed_only')
    expect(badgeForRow({ resolution_source: 'user_confirmed', brand_id: 'b1' })).toBe('user_chose_database')
    expect(badgeForRow({ resolution_source: 'user_confirmed', brand_id: null })).toBe('generic')
    expect(badgeForRow({ resolution_source: 'cdci', verification: { outcome: 'verified' } })).toBe('verified')
    expect(badgeForRow({ resolution_source: 'cdci', verification: null })).toBe('brand')
  })
})

describe('reminderTimesFor', () => {
  it('returns the distinct scheduled times for one medicine in order', () => {
    const schedule = { doses: [
      { medId: 'm1', time: '08:00' }, { medId: 'm2', time: '08:30' }, { medId: 'm1', time: '20:00' }, { medId: 'm1', time: '08:00' },
    ] }
    expect(reminderTimesFor('m1', schedule)).toEqual(['08:00', '20:00'])
    expect(reminderTimesFor('m9', schedule)).toEqual([])
    expect(reminderTimesFor('m1', null)).toEqual([])
  })
})
```

Create `src/lib/image-resize.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { fitWithin } from './image-resize'

describe('fitWithin', () => {
  it('leaves a small image alone', () => {
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
  it('scales the long edge down and keeps the aspect ratio', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 })
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/drafts.test.js src/lib/image-resize.test.js`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement `drafts.js`**

Create `src/lib/meds/drafts.js`:

```js
import { parseFrequency } from './frequency'

/**
 * Client-side medicine drafts: what a confirmation card shows and what the
 * save request carries. Pure. Trust fields (source, confidence) are never
 * produced here; the server derives them.
 */

const fmt = n => String(Math.round(n * 1000) / 1000)
const clean = v => (typeof v === 'string' ? v.trim() : '')

function base(over) {
  return {
    localId: null, rawName: '', resolution: 'unresolved', brandId: null, entrySource: 'manual',
    badge: 'unresolved', compositionText: '', customComposition: null, verification: null, notes: [],
    doseText: '', frequencyCode: '', foodRelation: '', ...over,
  }
}

const saltText = salts => salts.map(s => (s.strengthMg != null ? `${s.name} ${fmt(s.strengthMg)} mg` : s.name)).join(' + ')

function validStrength(mg) {
  if (typeof mg !== 'number' || !(mg > 0) || mg >= 100000) throw new Error('Enter a strength in mg')
}

export function draftFromBrand(suggestion, localId) {
  return base({
    localId, rawName: suggestion.label, resolution: 'brand', brandId: suggestion.id,
    badge: 'brand', compositionText: suggestion.detail ?? '',
  })
}

export function draftFromSalt(suggestion, strengthMg, localId) {
  validStrength(strengthMg)
  const text = `${suggestion.label} ${fmt(strengthMg)} mg`
  return base({
    localId, rawName: text, resolution: 'user_confirmed', badge: 'generic', compositionText: text,
    customComposition: [{ salt_id: suggestion.id, strength_mg: strengthMg, unit: 'mg' }],
  })
}

export function addSaltToDraft(draft, suggestion, strengthMg) {
  if (draft.badge !== 'generic' || !draft.customComposition) throw new Error('Only a generic medicine can take another ingredient')
  validStrength(strengthMg)
  if (draft.customComposition.some(c => c.salt_id === suggestion.id)) throw new Error(`${suggestion.label} is already added`)
  const text = `${draft.compositionText} + ${suggestion.label} ${fmt(strengthMg)} mg`
  return {
    ...draft, rawName: text, compositionText: text,
    customComposition: [...draft.customComposition, { salt_id: suggestion.id, strength_mg: strengthMg, unit: 'mg' }],
  }
}

export function draftUnresolved(text, localId) {
  const name = clean(text)
  if (!name) throw new Error('Enter a medicine name')
  return base({ localId, rawName: name, notes: ['Not identified, so it is left out of the interaction checks.'] })
}

function summarise(scan) {
  const v = scan.verification
  return {
    outcome: v.outcome,
    brandId: v.brand?.id ?? null,
    viaCandidate: v.viaCandidate,
    differences: v.differences,
    excludedSalts: v.excludedSalts,
    printed: scan.printed.composition,
    expiry: scan.printed.expiry ?? null,
  }
}

/** Returns null for an unreadable strip. `choice` only matters for a mismatch. */
export function draftFromScan(scan, { choice = 'database', localId } = {}) {
  const v = scan.verification
  const verification = summarise(scan)

  switch (v.outcome) {
    case 'verified':
    case 'database_only':
      return base({
        localId, rawName: v.brand.name, resolution: 'brand', brandId: v.brand.id, entrySource: 'strip',
        badge: v.outcome, compositionText: saltText(v.brand.salts), verification,
        notes: v.viaCandidate ? [`Matched to the closest brand in the database: ${v.brand.name}.`] : [],
      })

    case 'mismatch':
      if (choice === 'printed') {
        if (v.usableSalts.length === 0 || v.excludedSalts.length > 0) throw new Error('The printed composition cannot be used')
        return base({
          localId, rawName: scan.printed.brandName ?? saltText(v.usableSalts), resolution: 'user_confirmed',
          entrySource: 'strip', badge: 'user_chose_printed', compositionText: saltText(v.usableSalts), verification,
          customComposition: v.usableSalts.map(s => ({ salt_id: s.saltId, strength_mg: s.strengthMg, unit: 'mg' })),
        })
      }
      return base({
        localId, rawName: v.brand.name, resolution: 'user_confirmed', brandId: v.brand.id, entrySource: 'strip',
        badge: 'user_chose_database', compositionText: saltText(v.brand.salts), verification,
      })

    case 'printed_only':
      return base({
        localId, rawName: scan.printed.brandName ?? saltText(v.usableSalts), resolution: 'strip_printed',
        entrySource: 'strip', badge: 'printed_only', compositionText: saltText(v.usableSalts), verification,
        customComposition: v.usableSalts.map(s => ({ salt_id: s.saltId, strength_mg: s.strengthMg, unit: 'mg' })),
        notes: v.excludedSalts.length ? [`Not recognised, so left out of the checks: ${v.excludedSalts.join(', ')}.`] : [],
      })

    default:
      return null
  }
}

export function draftToPayload(draft) {
  const p = { raw_name: draft.rawName, resolution: draft.resolution, entry_source: draft.entrySource }
  if (draft.brandId) p.brand_id = draft.brandId
  if (draft.customComposition) p.custom_composition = draft.customComposition
  if (draft.verification) p.verification = draft.verification
  const dose = clean(draft.doseText)
  if (dose) p.dose_text = dose
  const freq = clean(draft.frequencyCode)
  if (freq) p.frequency_code = freq
  if (draft.foodRelation) p.food_relation = draft.foodRelation
  return p
}

export function describeFrequency(code) {
  const c = clean(code)
  if (!c) return { ok: true, text: '' }
  const f = parseFrequency(c)
  if (!f.parsed) return { ok: false, text: '' }
  if (f.asNeeded) return { ok: true, text: 'as needed' }
  if (f.atBedtime) return { ok: true, text: 'at bedtime' }
  return { ok: true, text: f.slots.join(' + ') }
}

export function describeDifference(d) {
  if (d.kind === 'extra') return `${d.name}: printed on the strip but not in the database record.`
  if (d.kind === 'missing') return `${d.name}: in the database record but not printed on the strip.`
  return `${d.name}: the strip says ${fmt(d.printedMg)} mg, the database says ${fmt(d.dbMg)} mg.`
}

export function cleanDefaults(raw) {
  const out = {}
  if (clean(raw?.start_date)) out.start_date = clean(raw.start_date)
  const days = Number.parseInt(raw?.duration_days, 10)
  if (Number.isInteger(days) && days > 0) out.duration_days = days
  if (clean(raw?.prescribed_by)) out.prescribed_by = clean(raw.prescribed_by)
  return out
}

export function badgeForRow(row) {
  switch (row.resolution_source) {
    case 'unresolved': return 'unresolved'
    case 'strip_printed': return 'printed_only'
    case 'user_confirmed': return row.brand_id ? 'user_chose_database' : 'generic'
    default: return row.verification?.outcome === 'verified' ? 'verified' : 'brand'
  }
}

export function reminderTimesFor(medId, schedule) {
  const times = (schedule?.doses ?? []).filter(d => d.medId === medId).map(d => d.time)
  return [...new Set(times)].sort()
}
```

Create `src/lib/image-resize.js`:

```js
/** Fits an image inside a square of `maxEdge` px, keeping its aspect ratio. */
export function fitWithin(width, height, maxEdge) {
  const longest = Math.max(width, height)
  if (longest <= maxEdge) return { width, height }
  const scale = maxEdge / longest
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

/**
 * Browser only. Phone photos are several MB; Vercel rejects request bodies over
 * 4.5 MB, so the photo is shrunk and re-encoded as JPEG before upload.
 */
export async function resizeImage(file, maxEdge = 1600, quality = 0.85) {
  const bitmap = await createImageBitmap(file)
  const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('Could not process that photo. Please try another one.')
  return new File([blob], 'strip.jpg', { type: 'image/jpeg' })
}
```

Create `src/lib/meds-client.js`:

```js
import { supabase } from '@/lib/supabase'

/** Browser fetch that adds the signed-in user's JWT and turns failures into Errors carrying the server's message. */
export async function authedFetch(path, init = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')

  const res = await fetch(path, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${session.access_token}` },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(body.error ?? 'Something went wrong. Please try again.')
    err.status = res.status
    err.body = body
    throw err
  }
  return body
}

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const searchMedicines = q => authedFetch(`/api/medicines/search?q=${encodeURIComponent(q)}`)

export function scanStrip(patientId, file) {
  const form = new FormData()
  form.append('file', file)
  return authedFetch(`/api/patients/${patientId}/medications/scan`, { method: 'POST', body: form })
}

export const fetchMedications = patientId => authedFetch(`/api/patients/${patientId}/medications`)
export const fetchReview = patientId => authedFetch(`/api/patients/${patientId}/review`)
export const previewReview = (patientId, body) => authedFetch(`/api/patients/${patientId}/review/preview`, json('POST', body))
export const saveMedications = (patientId, body) => authedFetch(`/api/patients/${patientId}/medications`, json('POST', body))
export const patchMedication = (id, body) => authedFetch(`/api/medications/${id}`, json('PATCH', body))
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/lib/meds/drafts.test.js src/lib/image-resize.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/drafts.js src/lib/meds/drafts.test.js src/lib/image-resize.js src/lib/image-resize.test.js src/lib/meds-client.js
git commit -m "feat: client drafts, strip photo resize and API client" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 10: UI — components and the `/patients/[id]/meds` page

No unit tests: the repo has no component-test setup, and every decision these components make lives in the tested pure modules (Tasks 2–9). Verification is by running the app (Step 8). Follow the existing design system: `rounded-2xl` cards on `bg-white dark:bg-slate-900` with `border-slate-200 dark:border-slate-800`, sky/teal accents, `cn()` from `@/lib/utils`, inline SVGs, `easeOut` 200–350 ms, and loading / empty / error / populated states.

**Files:**
- Create: `src/components/med-ui.js` (badge, severity chip)
- Create: `src/components/med-search-box.js`
- Create: `src/components/confirm-card.js`
- Create: `src/components/med-tray.js`
- Create: `src/components/findings-panel.js`
- Create: `src/components/today-timeline.js`
- Create: `src/components/med-list.js`
- Create: `src/app/patients/[id]/meds/page.js`
- Modify: `src/components/patient-card.js` (link to the page)

**Interfaces:**
- Consumes: everything in Task 9; `CameraModal` (`{ open, onClose, onCapture(file) }`); the API responses from Tasks 7–8.
- Produces: the page at `/patients/<patientId>/meds`.

- [ ] **Step 1: Shared badge and severity pieces**

Create `src/components/med-ui.js`:

```jsx
import { cn } from '@/lib/utils'

const TONES = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:ring-emerald-800',
  sky: 'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-900/20 dark:text-sky-300 dark:ring-sky-800',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:ring-amber-800',
  red: 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/20 dark:text-red-300 dark:ring-red-800',
  slate: 'bg-slate-100 text-slate-600 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700',
}

export const BADGES = {
  verified: { label: 'Matches database', tone: 'emerald' },
  database_only: { label: 'From database', tone: 'sky' },
  brand: { label: 'From database', tone: 'sky' },
  printed_only: { label: 'Read from strip only', tone: 'amber' },
  generic: { label: 'Generic ingredient', tone: 'sky' },
  user_chose_database: { label: 'Database version chosen', tone: 'sky' },
  user_chose_printed: { label: 'Printed version chosen', tone: 'amber' },
  unresolved: { label: 'Not identified · left out of checks', tone: 'slate' },
}

export function Badge({ kind }) {
  const b = BADGES[kind] ?? BADGES.unresolved
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[b.tone])}>
      {b.label}
    </span>
  )
}

export const SEVERITY = {
  major: { label: 'Major', tone: 'red' },
  moderate: { label: 'Moderate', tone: 'amber' },
  minor: { label: 'Minor', tone: 'emerald' },
  info: { label: 'Note', tone: 'slate' },
}

export function SeverityChip({ severity }) {
  const s = SEVERITY[severity] ?? SEVERITY.info
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', TONES[s.tone])}>
      {s.label}
    </span>
  )
}

export const CARD = 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm'
export const BTN_PRIMARY = 'inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium px-4 py-2 transition-colors duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
export const BTN_GHOST = 'inline-flex items-center justify-center gap-1.5 rounded-xl text-sm font-medium px-3 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-200 cursor-pointer disabled:opacity-50'
export const INPUT = 'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500'
```

- [ ] **Step 2: Search box with suggestions**

Create `src/components/med-search-box.js`:

```jsx
'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { searchMedicines } from '@/lib/meds-client'
import { INPUT } from '@/components/med-ui'

/** Debounced medicine/ingredient search. Calls onPick with a suggestion, or { kind: 'text', label } for free text. */
export default function MedSearchBox({ onPick, placeholder = 'Type a medicine or ingredient…', disabled }) {
  const [text, setText] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState(-1)
  const latest = useRef(0)

  useEffect(() => {
    const q = text.trim()
    if (q.length < 2) {
      setResults([])
      setLoading(false)
      return
    }
    const id = ++latest.current
    setLoading(true)
    const timer = setTimeout(async () => {
      try {
        const { results: found } = await searchMedicines(q)
        if (id === latest.current) { setResults(found); setError(''); setActive(-1) }
      } catch (err) {
        if (id === latest.current) setError(err.message)
      } finally {
        if (id === latest.current) setLoading(false)
      }
    }, 200)
    return () => clearTimeout(timer)
  }, [text])

  const showFreeText = text.trim().length >= 2
  const rows = [...results, ...(showFreeText ? [{ kind: 'text', key: 'text', label: text.trim() }] : [])]

  function pick(row) {
    onPick(row)
    setText('')
    setResults([])
    setOpen(false)
    setActive(-1)
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(i => Math.min(i + 1, rows.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter' && active >= 0 && rows[active]) { e.preventDefault(); pick(rows[active]) }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="relative">
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls="med-suggestions"
        aria-autocomplete="list"
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        onChange={e => { setText(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        className={INPUT}
      />
      {open && showFreeText && (
        <ul
          id="med-suggestions"
          role="listbox"
          className="absolute z-20 mt-1 w-full max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg"
        >
          {loading && rows.length === 1 && <li className="px-3 py-2 text-sm text-slate-400">Searching…</li>}
          {error && <li className="px-3 py-2 text-sm text-red-500">{error}</li>}
          {rows.map((row, i) => (
            <li
              key={row.key}
              role="option"
              aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); pick(row) }}
              onMouseEnter={() => setActive(i)}
              className={cn(
                'px-3 py-2 cursor-pointer text-sm',
                i === active ? 'bg-sky-50 dark:bg-sky-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800'
              )}
            >
              {row.kind === 'text' ? (
                <span className="text-slate-500 dark:text-slate-400">
                  Can&apos;t find it? Add <span className="font-medium text-slate-700 dark:text-slate-200">&ldquo;{row.label}&rdquo;</span> as not identified
                </span>
              ) : (
                <>
                  <span className="font-medium text-slate-900 dark:text-slate-50">{row.label}</span>
                  {row.kind === 'salt' && <span className="ml-2 text-xs text-sky-600 dark:text-sky-400">generic</span>}
                  {row.kind === 'brand' && row.detail && (
                    <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">{row.detail}</span>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
```

- [ ] **Step 3: Confirmation card**

Create `src/components/confirm-card.js`:

```jsx
'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Badge, CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'
import { draftFromScan, describeFrequency, describeDifference } from '@/lib/meds/drafts'

const FREQ_CODES = ['OD', 'BD', 'TDS', 'QID', 'HS', 'SOS', '1-0-0', '1-0-1', '1-1-1', '0-0-1']

/**
 * Confirmation card for one medicine. Pass either a ready `draft` (typed entry)
 * or a `scan` (strip result, optionally with its `photoUrl`). Nothing is saved
 * here: "Add to tray" hands the finished draft to the page.
 */
export default function ConfirmCard({ draft, scan, localId, photoUrl, onAdd, onCancel, onAddIngredient }) {
  const [choice, setChoice] = useState('database')
  const [doseText, setDoseText] = useState('')
  const [frequencyCode, setFrequencyCode] = useState('')
  const [foodRelation, setFoodRelation] = useState('')

  const mismatch = scan?.verification.outcome === 'mismatch'
  const current = useMemo(
    () => (scan ? draftFromScan(scan, { choice, localId }) : draft),
    [scan, draft, choice, localId]
  )
  if (!current) return null

  const freq = describeFrequency(frequencyCode)
  const printedUsable = mismatch && scan.verification.usableSalts.length > 0 && scan.verification.excludedSalts.length === 0

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={`${CARD} p-4 space-y-4`}
    >
      <div className="flex gap-3">
        {photoUrl && <img src={photoUrl} alt="Photo of the medicine strip" className="w-20 h-20 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700" />}
        <div className="min-w-0 space-y-1">
          <p className="font-semibold text-slate-900 dark:text-slate-50 truncate">{current.rawName}</p>
          <Badge kind={current.badge} />
          {current.compositionText && (
            <p className="text-sm text-slate-600 dark:text-slate-300">{current.compositionText}</p>
          )}
        </div>
      </div>

      {current.notes.map(n => (
        <p key={n} className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2">{n}</p>
      ))}

      {mismatch && (
        <fieldset className="space-y-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-900/10 p-3">
          <legend className="px-1 text-sm font-medium text-amber-800 dark:text-amber-300">The strip and the database disagree</legend>
          <ul className="text-xs text-slate-700 dark:text-slate-300 list-disc pl-4 space-y-0.5">
            {scan.verification.differences.map(d => <li key={`${d.kind}-${d.name}`}>{describeDifference(d)}</li>)}
          </ul>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input type="radio" name="choice" checked={choice === 'database'} onChange={() => setChoice('database')} className="mt-1" />
            <span>Use the database version <span className="text-slate-500">({scan.verification.brand.name})</span></span>
          </label>
          <label className={`flex items-start gap-2 text-sm ${printedUsable ? 'cursor-pointer' : 'opacity-50'}`}>
            <input type="radio" name="choice" disabled={!printedUsable} checked={choice === 'printed'} onChange={() => setChoice('printed')} className="mt-1" />
            <span>Use what is printed on my strip{!printedUsable && ' (some ingredients are not in our database)'}</span>
          </label>
        </fieldset>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 space-y-1">
          Dose
          <input className={INPUT} value={doseText} onChange={e => setDoseText(e.target.value)} placeholder="1 tablet" maxLength={100} />
        </label>
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 space-y-1">
          How often
          <input
            className={INPUT} list="freq-codes" value={frequencyCode} onChange={e => setFrequencyCode(e.target.value)}
            placeholder="BD, 1-0-1…" aria-invalid={!freq.ok}
          />
          <datalist id="freq-codes">{FREQ_CODES.map(c => <option key={c} value={c} />)}</datalist>
          <span className={freq.ok ? 'text-slate-400' : 'text-red-500'}>
            {freq.ok ? freq.text : 'Not recognised. Try BD, TDS or 1-0-1.'}
          </span>
        </label>
        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 space-y-1">
          With food
          <select className={INPUT} value={foodRelation} onChange={e => setFoodRelation(e.target.value)}>
            <option value="">No instruction</option>
            <option value="before">Before food</option>
            <option value="after">After food</option>
            <option value="with">With food</option>
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        {current.badge === 'generic' && onAddIngredient
          ? <button type="button" className={BTN_GHOST} onClick={() => onAddIngredient({ ...current, doseText, frequencyCode, foodRelation })}>+ Add another ingredient</button>
          : <span />}
        <div className="flex gap-2">
          <button type="button" className={BTN_GHOST} onClick={onCancel}>Cancel</button>
          <button
            type="button" className={BTN_PRIMARY} disabled={!freq.ok}
            onClick={() => onAdd({ ...current, doseText, frequencyCode, foodRelation })}
          >
            Add to tray
          </button>
        </div>
      </div>
    </motion.div>
  )
}
```

- [ ] **Step 4: Findings panel and today's timeline**

Create `src/components/findings-panel.js`:

```jsx
import { CARD, SeverityChip } from '@/components/med-ui'

const TITLES = {
  duplicate_salt: 'Same ingredient in more than one medicine',
  interaction: 'Possible interaction',
  unverified_input: 'Not fully checked',
}

const NOT_COUNTED = { pending: 'waiting for your confirmation', unresolved: 'not identified' }

export const DISCLAIMER =
  'For information only, not medical advice. Please talk to your doctor or pharmacist about anything here. FamilyDoc never tells you to start, stop or change a medicine.'

/** `medCount` is how many medicines were checked, so an empty list can say what "nothing found" covers. */
export default function FindingsPanel({ title = 'Checks', findings, notCounted = [], medCount = 0, loading, error }) {
  return (
    <section className={`${CARD} p-4 space-y-3`} aria-live="polite">
      <h2 className="font-semibold text-slate-900 dark:text-slate-50">{title}</h2>

      {loading && <p className="text-sm text-slate-400">Checking…</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}

      {!loading && !error && findings.length === 0 && medCount > 0 && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No repeated ingredients or known interactions found among {medCount} {medCount === 1 ? 'medicine' : 'medicines'}.
          This only covers what is in our database, so it is not a guarantee.
        </p>
      )}
      {!loading && !error && medCount === 0 && findings.length === 0 && (
        <p className="text-sm text-slate-400">Add medicines to see checks here.</p>
      )}

      <ul className="space-y-3">
        {findings.map((f, i) => (
          <li key={`${f.type}-${i}`} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex items-center gap-2">
              <SeverityChip severity={f.severity} />
              <span className="text-sm font-medium text-slate-900 dark:text-slate-50">{TITLES[f.type] ?? 'Note'}</span>
            </div>
            {f.medications.length > 0 && <p className="text-sm text-slate-700 dark:text-slate-200">{f.medications.join(' + ')}</p>}
            <p className="text-sm text-slate-600 dark:text-slate-300">{f.mechanism}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{f.advice}</p>
            {f.type !== 'unverified_input' && f.confidence < 0.8 && (
              <p className="text-xs text-amber-700 dark:text-amber-300">Based on a composition that has not been verified against the database.</p>
            )}
            <p className="text-xs text-slate-400">Source: {f.sourceRef}</p>
          </li>
        ))}
      </ul>

      {notCounted.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Not included in these checks: {notCounted.map(n => `${n.name} (${NOT_COUNTED[n.reason]})`).join('; ')}.
        </p>
      )}

      <p className="text-xs text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">{DISCLAIMER}</p>
    </section>
  )
}
```

Create `src/components/today-timeline.js`:

```jsx
import { CARD } from '@/components/med-ui'

const FOOD = { before: 'before food', after: 'after food', with: 'with food' }

export default function TodayTimeline({ schedule }) {
  const { doses = [], asNeeded = [], conflicts = [] } = schedule ?? {}
  if (doses.length === 0 && asNeeded.length === 0) return null

  return (
    <section className={`${CARD} p-4 space-y-3`}>
      <h2 className="font-semibold text-slate-900 dark:text-slate-50">Today</h2>

      <ol className="space-y-2">
        {doses.map((d, i) => (
          <li key={`${d.medId}-${d.time}-${i}`} className="flex gap-3">
            <span className="w-14 shrink-0 text-sm font-mono text-sky-600 dark:text-sky-400">{d.time}</span>
            <div className="min-w-0">
              <p className="text-sm text-slate-900 dark:text-slate-50">
                {d.medication}
                {d.doseText && <span className="text-slate-500 dark:text-slate-400"> · {d.doseText}</span>}
                {d.foodRelation && <span className="text-slate-500 dark:text-slate-400"> · {FOOD[d.foodRelation]}</span>}
              </p>
              {d.shifted && d.reason && <p className="text-xs text-amber-700 dark:text-amber-300">{d.reason}</p>}
            </div>
          </li>
        ))}
      </ol>

      {asNeeded.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Only when needed: {asNeeded.map(a => a.medication).join(', ')}. These are not scheduled.
        </p>
      )}

      {conflicts.map((c, i) => (
        <p key={i} className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">
          {c.reason} Please ask your doctor how to space them.
        </p>
      ))}
    </section>
  )
}
```

- [ ] **Step 5: Tray and medication list**

Create `src/components/med-tray.js`:

```jsx
'use client'

import { Badge, CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'
import FindingsPanel from '@/components/findings-panel'

/** The batch tray: medicines confirmed but not yet saved, with shared treatment details. */
export default function MedTray({ tray, defaults, onDefaults, onRemove, onSave, saving, preview, previewLoading, previewError, failedIndex }) {
  if (tray.length === 0) return null
  const set = key => e => onDefaults({ ...defaults, [key]: e.target.value })

  return (
    <section className={`${CARD} p-4 space-y-4 ring-2 ring-sky-500/20`}>
      <h2 className="font-semibold text-slate-900 dark:text-slate-50">
        {tray.length} {tray.length === 1 ? 'medicine' : 'medicines'} ready to save
      </h2>

      <ul className="space-y-2">
        {tray.map((d, i) => (
          <li
            key={d.localId}
            className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${i === failedIndex ? 'border-red-300 dark:border-red-700' : 'border-slate-200 dark:border-slate-800'}`}
          >
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-50 truncate">{d.rawName}</p>
              <Badge kind={d.badge} />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {[d.doseText, d.frequencyCode, d.foodRelation && `${d.foodRelation} food`].filter(Boolean).join(' · ') || 'No dose or frequency entered'}
              </p>
            </div>
            <button type="button" className={BTN_GHOST} onClick={() => onRemove(d.localId)} aria-label={`Remove ${d.rawName}`}>Remove</button>
          </li>
        ))}
      </ul>

      <fieldset className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <legend className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Applies to all (optional)</legend>
        <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">Start date
          <input type="date" className={INPUT} value={defaults.start_date} onChange={set('start_date')} />
        </label>
        <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">Days
          <input type="number" min="1" max="3650" className={INPUT} value={defaults.duration_days} onChange={set('duration_days')} placeholder="5" />
        </label>
        <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">Prescribed by
          <input className={INPUT} value={defaults.prescribed_by} onChange={set('prescribed_by')} placeholder="Dr…" maxLength={120} />
        </label>
      </fieldset>

      <FindingsPanel
        title="Check before saving (not yet saved)"
        findings={preview?.findings ?? []}
        notCounted={preview?.notCounted ?? []}
        medCount={preview?.checked ?? 0}
        loading={previewLoading}
        error={previewError}
      />
      {preview?.duplicates?.length > 0 && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          Already on the patient&apos;s list, remove from the tray: {preview.duplicates.join(', ')}.
        </p>
      )}

      <div className="flex justify-end">
        <button type="button" className={BTN_PRIMARY} onClick={onSave} disabled={saving || preview?.duplicates?.length > 0}>
          {saving ? 'Saving…' : `Save all (${tray.length})`}
        </button>
      </div>
    </section>
  )
}
```

Create `src/components/med-list.js`:

```jsx
'use client'

import { useState } from 'react'
import { Badge, CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'
import { badgeForRow, describeFrequency, reminderTimesFor } from '@/lib/meds/drafts'

const FREQ_CODES = ['OD', 'BD', 'TDS', 'QID', 'HS', 'SOS', '1-0-1', '1-1-1']

function Row({ med, schedule, busy, onStop, onReminders, children }) {
  const suggested = reminderTimesFor(med.id, schedule)
  const times = med.reminder_times?.length ? med.reminder_times : suggested
  const canRemind = med.status === 'active' && times.length > 0

  return (
    <li className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-50 truncate">{med.raw_name}</p>
          <Badge kind={badgeForRow(med)} />
          {med.salts?.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{med.salts.map(s => s.name).join(' + ')}</p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {[med.dose_text, med.frequency_code && `${med.frequency_code} (${describeFrequency(med.frequency_code).text})`,
              med.end_date && `until ${med.end_date}`].filter(Boolean).join(' · ') || 'No dose or frequency entered'}
          </p>
        </div>
        <button type="button" className={BTN_GHOST} disabled={busy} onClick={() => onStop(med.id)}>Stop</button>
      </div>

      {children}

      {med.status === 'active' && (
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox" checked={med.reminders_enabled} disabled={busy || (!canRemind && !med.reminders_enabled)}
              onChange={e => onReminders(med.id, e.target.checked ? { times, enabled: true } : { enabled: false })}
            />
            Remind me
            {!canRemind && !med.reminders_enabled && <span className="text-xs text-slate-400">(add a frequency to get times)</span>}
          </label>
          {med.reminders_enabled && (
            <div className="flex flex-wrap gap-2 items-center">
              {times.map((t, i) => (
                <input
                  key={`${t}-${i}`} type="time" defaultValue={t} disabled={busy}
                  onBlur={e => {
                    if (!e.target.value || e.target.value === t) return
                    const next = [...times]
                    next[i] = e.target.value
                    onReminders(med.id, { times: [...new Set(next)].sort(), enabled: true })
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-sm"
                />
              ))}
              <span className="text-xs text-slate-400">Times are saved. Notifications arrive in a later update.</span>
            </div>
          )}
        </div>
      )}
    </li>
  )
}

function PendingExtras({ med, busy, onConfirm }) {
  const [freq, setFreq] = useState(med.frequency_code ?? '')
  const ok = describeFrequency(freq).ok
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input className={`${INPUT} max-w-[10rem]`} list="pending-freq" value={freq} onChange={e => setFreq(e.target.value)} placeholder="How often" aria-label={`How often for ${med.raw_name}`} />
      <datalist id="pending-freq">{FREQ_CODES.map(c => <option key={c} value={c} />)}</datalist>
      <button
        type="button" className={BTN_PRIMARY} disabled={busy || !ok}
        onClick={() => onConfirm(med.id, freq.trim() && freq.trim() !== med.frequency_code ? { frequency_code: freq.trim() } : {})}
      >
        I&apos;m taking this
      </button>
    </div>
  )
}

export default function MedList({ meds, schedule, busyId, onConfirm, onConfirmAll, onStop, onReminders, loading, error }) {
  const pending = meds.filter(m => m.status === 'pending')
  const active = meds.filter(m => m.status === 'active' && m.active)
  const finished = meds.filter(m => m.status === 'stopped' || m.status === 'completed' || (m.status === 'active' && !m.active))

  return (
    <div className="space-y-4">
      {error && <p className="text-sm text-red-500">{error}</p>}
      {loading && <p className="text-sm text-slate-400">Loading medicines…</p>}

      {pending.length > 0 && (
        <section className={`${CARD} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-slate-900 dark:text-slate-50">Review these</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Read from a prescription. They only count in the checks once you confirm.</p>
            </div>
            <button type="button" className={BTN_GHOST} disabled={Boolean(busyId)} onClick={() => onConfirmAll(pending.map(p => p.id))}>Confirm all</button>
          </div>
          <ul className="space-y-2">
            {pending.map(m => (
              <Row key={m.id} med={m} schedule={schedule} busy={busyId === m.id} onStop={onStop} onReminders={onReminders}>
                <PendingExtras med={m} busy={busyId === m.id} onConfirm={onConfirm} />
              </Row>
            ))}
          </ul>
        </section>
      )}

      <section className={`${CARD} p-4 space-y-3`}>
        <h2 className="font-semibold text-slate-900 dark:text-slate-50">Active medicines</h2>
        {!loading && active.length === 0 && (
          <p className="text-sm text-slate-400">No active medicines yet. Search above or scan a strip to add one.</p>
        )}
        <ul className="space-y-2">
          {active.map(m => <Row key={m.id} med={m} schedule={schedule} busy={busyId === m.id} onStop={onStop} onReminders={onReminders} />)}
        </ul>
      </section>

      {finished.length > 0 && (
        <details className="text-sm text-slate-500 dark:text-slate-400">
          <summary className="cursor-pointer">Stopped or finished ({finished.length})</summary>
          <ul className="mt-2 list-disc pl-5">{finished.map(m => <li key={m.id}>{m.raw_name}</li>)}</ul>
        </details>
      )}
    </div>
  )
}
```

- [ ] **Step 6: The page**

Create `src/app/patients/[id]/meds/page.js`:

```jsx
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  scanStrip, fetchMedications, fetchReview, previewReview, saveMedications, patchMedication,
} from '@/lib/meds-client'
import { resizeImage } from '@/lib/image-resize'
import {
  draftFromBrand, draftFromSalt, addSaltToDraft, draftUnresolved, draftToPayload, cleanDefaults,
} from '@/lib/meds/drafts'
import { openRowKey } from '@/lib/meds/medication-input'
import CameraModal from '@/components/camera-modal'
import MedSearchBox from '@/components/med-search-box'
import ConfirmCard from '@/components/confirm-card'
import MedTray from '@/components/med-tray'
import MedList from '@/components/med-list'
import FindingsPanel from '@/components/findings-panel'
import TodayTimeline from '@/components/today-timeline'
import { CARD, BTN_PRIMARY, BTN_GHOST, INPUT } from '@/components/med-ui'

const EMPTY_DEFAULTS = { start_date: '', duration_days: '', prescribed_by: '' }
const keyOf = d => openRowKey({ brand_id: d.brandId, raw_name: d.rawName })

export default function PatientMedsPage() {
  const { id: patientId } = useParams()
  const nextId = useRef(0)
  const newId = () => `d${++nextId.current}`

  const [patient, setPatient] = useState(null)
  const [meds, setMeds] = useState([])
  const [review, setReview] = useState({ findings: [], schedule: null, notCounted: [], checked: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState(null)

  const [card, setCard] = useState(null) // { scan, photoUrl, localId } | { draft }
  const [pendingSalt, setPendingSalt] = useState(null) // suggestion awaiting a strength
  const [strength, setStrength] = useState('')
  const [extending, setExtending] = useState(null) // generic draft receiving another ingredient
  const [tray, setTray] = useState([])
  const [defaults, setDefaults] = useState(EMPTY_DEFAULTS)
  const [saving, setSaving] = useState(false)
  const [failedIndex, setFailedIndex] = useState(null)
  const [preview, setPreview] = useState(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')

  const [cameraOpen, setCameraOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const fileInput = useRef(null)

  const reload = useCallback(async () => {
    try {
      const [m, r] = await Promise.all([fetchMedications(patientId), fetchReview(patientId)])
      setMeds(m.medications)
      setReview(r)
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [patientId])

  useEffect(() => {
    supabase.from('patients').select('id,name').eq('id', patientId).maybeSingle().then(({ data }) => setPatient(data))
    reload()
  }, [patientId, reload])

  // Preview the checks for the tray, debounced, ignoring stale answers.
  const previewSeq = useRef(0)
  useEffect(() => {
    if (tray.length === 0) { setPreview(null); setPreviewError(''); return }
    const id = ++previewSeq.current
    setPreviewLoading(true)
    const timer = setTimeout(async () => {
      try {
        const body = { medications: tray.map(draftToPayload), defaults: cleanDefaults(defaults) }
        const out = await previewReview(patientId, body)
        if (id === previewSeq.current) {
          setPreview(out)
          setPreviewError('')
        }
      } catch (err) {
        if (id === previewSeq.current) setPreviewError(err.message)
      } finally {
        if (id === previewSeq.current) setPreviewLoading(false)
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [tray, defaults, patientId])

  // Warn before leaving with unsaved medicines.
  useEffect(() => {
    if (tray.length === 0) return
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [tray.length])

  function closeCard() {
    if (card?.photoUrl) URL.revokeObjectURL(card.photoUrl)
    setCard(null)
    setExtending(null)
  }

  function onPick(row) {
    setNotice('')
    if (row.kind === 'brand') setCard({ draft: draftFromBrand(row, newId()) })
    else if (row.kind === 'salt') { setPendingSalt(row); setStrength('') }
    else setCard({ draft: draftUnresolved(row.label, newId()) })
  }

  function submitStrength(e) {
    e.preventDefault()
    try {
      const mg = Number(strength)
      const draft = extending ? addSaltToDraft(extending, pendingSalt, mg) : draftFromSalt(pendingSalt, mg, newId())
      setCard({ draft })
      setPendingSalt(null)
      setExtending(null)
    } catch (err) {
      setNotice(err.message)
    }
  }

  async function onScanFile(file) {
    setNotice('')
    setScanning(true)
    try {
      const small = await resizeImage(file)
      const scan = await scanStrip(patientId, small)
      if (scan.verification.outcome === 'unreadable') {
        setNotice(scan.verification.reason === 'no_known_salts'
          ? 'We could read the strip, but none of its ingredients are in our database. Try typing the medicine instead.'
          : 'We could not read that strip. Try a sharper, well-lit photo of the printed side, or type the name.')
        return
      }
      setCard({ scan, photoUrl: URL.createObjectURL(small), localId: newId() })
    } catch (err) {
      setNotice(err.message)
    } finally {
      setScanning(false)
    }
  }

  function addToTray(draft) {
    if (tray.some(t => keyOf(t) === keyOf(draft))) {
      setNotice(`${draft.rawName} is already in the tray.`)
    } else {
      setTray(t => [...t, draft])
      setNotice('')
    }
    closeCard()
  }

  async function saveAll() {
    setSaving(true)
    setFailedIndex(null)
    try {
      const out = await saveMedications(patientId, { medications: tray.map(draftToPayload), defaults: cleanDefaults(defaults) })
      setNotice(`Saved ${out.medications.length} ${out.medications.length === 1 ? 'medicine' : 'medicines'}.`)
      setTray([])
      setDefaults(EMPTY_DEFAULTS)
      await reload()
    } catch (err) {
      setNotice(err.message)
      if (Number.isInteger(err.body?.index)) setFailedIndex(err.body.index)
    } finally {
      setSaving(false)
    }
  }

  async function change(id, body) {
    setBusyId(id)
    try {
      await patchMedication(id, body)
      await reload()
    } catch (err) {
      setNotice(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function confirmAll(ids) {
    setBusyId(ids[0])
    try {
      for (const id of ids) await patchMedication(id, { action: 'confirm' })
    } catch (err) {
      setNotice(err.message)
    } finally {
      setBusyId(null)
      await reload()
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link href="/dashboard" className="text-sm text-sky-600 dark:text-sky-400 hover:underline">← Back</Link>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-50">
            {patient ? `${patient.name}'s medicines` : 'Medicines'}
          </h1>
        </div>
      </div>

      <section className={`${CARD} p-4 space-y-3`}>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <MedSearchBox
              onPick={onPick}
              disabled={Boolean(card) || scanning}
              placeholder={extending ? `Ingredient to add to ${extending.rawName}…` : 'Type a medicine name or ingredient…'}
            />
          </div>
          <button type="button" className={BTN_PRIMARY} disabled={Boolean(card) || scanning} onClick={() => setCameraOpen(true)}>
            {scanning ? 'Reading strip…' : 'Scan strip'}
          </button>
          <button type="button" className={BTN_GHOST} disabled={Boolean(card) || scanning} onClick={() => fileInput.current?.click()}>
            Upload photo
          </button>
          <input
            ref={fileInput} type="file" accept="image/*" className="hidden"
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onScanFile(f) }}
          />
        </div>

        {pendingSalt && (
          <form onSubmit={submitStrength} className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-slate-500 dark:text-slate-400 space-y-1">
              Strength of {pendingSalt.label} (mg)
              <input className={`${INPUT} w-40`} inputMode="decimal" value={strength} onChange={e => setStrength(e.target.value)} placeholder="500" autoFocus />
            </label>
            <button type="submit" className={BTN_PRIMARY}>Continue</button>
            <button type="button" className={BTN_GHOST} onClick={() => { setPendingSalt(null); setExtending(null) }}>Cancel</button>
          </form>
        )}

        {notice && <p role="status" className="text-sm text-amber-700 dark:text-amber-300">{notice}</p>}
      </section>

      {card && (
        <ConfirmCard
          draft={card.draft} scan={card.scan} photoUrl={card.photoUrl} localId={card.localId}
          onAdd={addToTray} onCancel={closeCard}
          onAddIngredient={d => { setExtending(d); setCard(null) }}
        />
      )}

      <MedTray
        tray={tray} defaults={defaults} onDefaults={setDefaults}
        onRemove={id => setTray(t => t.filter(d => d.localId !== id))}
        onSave={saveAll} saving={saving} failedIndex={failedIndex}
        preview={preview} previewLoading={previewLoading} previewError={previewError}
      />

      <MedList
        meds={meds} schedule={review.schedule} busyId={busyId} loading={loading} error={error}
        onConfirm={(id, edits) => change(id, { action: 'confirm', ...edits })}
        onConfirmAll={confirmAll}
        onStop={id => change(id, { action: 'stop' })}
        onReminders={(id, r) => change(id, { action: 'edit', reminder_times: r.times, reminders_enabled: r.enabled })}
      />

      <FindingsPanel findings={review.findings} notCounted={review.notCounted} medCount={review.checked} loading={loading} error={error} />
      <TodayTimeline schedule={review.schedule} />

      <CameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={onScanFile} />
    </main>
  )
}
```

- [ ] **Step 7: Link from the patient card**

In `src/components/patient-card.js`: add `import Link from 'next/link'` below the `framer-motion` import, and insert immediately before the line `      {/* Right indicator */}`:

```jsx
      <Link
        href={`/patients/${patient.id}/meds`}
        onClick={(e) => e.stopPropagation()}
        className="shrink-0 text-xs font-medium text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-900/20 hover:bg-sky-100 dark:hover:bg-sky-900/30 px-2.5 py-1 rounded-lg transition-colors duration-150"
      >
        Medicines
      </Link>

```

- [ ] **Step 8: Run the app and look at it**

Run: `npx vitest run` (Expected: PASS, nothing regressed), then `npm run dev` and open `http://localhost:3000/dashboard`, sign in, and select a patient.

Check, and fix anything that is wrong before committing:
1. The patient card shows a **Medicines** link; clicking it opens `/patients/<id>/meds` (and does not select/deselect the card).
2. The empty state shows "No active medicines yet…". No console errors.
3. Typing `dolo` shows a dropdown with `Dolo 650` and its composition line; typing `combiflm` still finds Combiflam; typing `paracet` shows `paracetamol` marked generic; the last row offers "Add … as not identified".
4. Layout holds at phone width (resize to ~390 px) and in dark mode.

- [ ] **Step 9: Commit**

```bash
git add src/components/med-ui.js src/components/med-search-box.js src/components/confirm-card.js src/components/med-tray.js src/components/med-list.js src/components/findings-panel.js src/components/today-timeline.js "src/app/patients" src/components/patient-card.js
git commit -m "feat: medicines page with search, strip scan, batch tray, checks and schedule" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Prescription suggestions in `process-document`

**Files:**
- Create: `src/lib/meds/ingest.js`, `src/lib/meds/ingest.test.js`
- Modify: `src/app/api/process-document/route.js` (prompt fields, suggestion step, response field)

**Interfaces:**
- Consumes: `resolveBrand` (`./salt-resolver`), `parseFrequency` (`./frequency`), `makeDbDeps` (Task 6), `dropDuplicateOpenRows` (Task 5).
- Produces: `buildPendingRows(medications, { deps, base, docDate }): Promise<Row[]>` where `base = { user_id, patient_id, document_id }`; every row has `status: 'pending'` and `entry_source: 'ocr'`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/ingest.test.js`:

```js
import { describe, it, expect, vi } from 'vitest'
import { buildPendingRows } from './ingest'

const dolo = { id: 'b-dolo', name: 'Dolo 650', source: 'cdci', confidence: 0.95, salts: [] }
const deps = over => ({
  findExact: vi.fn().mockResolvedValue(null),
  findSimilar: vi.fn().mockResolvedValue([]),
  resolveWithLLM: vi.fn().mockResolvedValue(null),
  cacheBrand: vi.fn().mockResolvedValue(null),
  ...over,
})
const base = { user_id: 'u1', patient_id: 'p1', document_id: 'doc1' }
const run = (meds, d = deps(), docDate = '2026-10-01') => buildPendingRows(meds, { deps: d, base, docDate })

describe('buildPendingRows', () => {
  it('resolves a known brand and keeps the prescription details, as a pending ocr row', async () => {
    const [row] = await run(
      [{ name: 'Tab Dolo 650', dosage: '1 tablet', frequency: 'BD', duration_days: 5, food_relation: 'after' }],
      deps({ findExact: vi.fn().mockResolvedValue(dolo) }))
    expect(row).toMatchObject({
      ...base, raw_name: 'Tab Dolo 650', brand_id: 'b-dolo', resolution_source: 'cdci', resolution_confidence: 0.95,
      dose_text: '1 tablet', frequency_code: 'BD', frequency_per_day: 2, food_relation: 'after', duration_days: 5,
      start_date: '2026-10-01', status: 'pending', entry_source: 'ocr',
    })
  })

  it('marks an unknown medicine unresolved with no brand and zero confidence', async () => {
    const [row] = await run([{ name: 'Squiggle' }])
    expect(row).toMatchObject({ brand_id: null, resolution_source: 'unresolved', resolution_confidence: 0, status: 'pending' })
  })

  it('does not auto-resolve a fuzzy candidate that needs confirmation', async () => {
    const d = deps({ findSimilar: vi.fn().mockResolvedValue([{ brand: dolo, similarity: 0.6 }]) })
    const [row] = await run([{ name: 'Dolo 65O' }], d)
    expect(row.brand_id).toBeNull()
    expect(row.resolution_source).toBe('unresolved')
  })

  it('never calls an LLM', async () => {
    const d = deps()
    await run([{ name: 'Squiggle' }], d)
    expect(d.resolveWithLLM).toHaveBeenCalledTimes(1) // resolveBrand asks the (null) dep; it answers nothing
    expect(d.cacheBrand).not.toHaveBeenCalled()
  })

  it('drops an unparseable frequency, a bad food relation and a bad duration instead of storing them', async () => {
    const [row] = await run([{ name: 'X', frequency: 'whenever', food_relation: 'during', duration_days: 0 }])
    expect(row).toMatchObject({ frequency_code: null, frequency_per_day: null, food_relation: null, duration_days: null })
    const [row2] = await run([{ name: 'Y', duration_days: 2.5 }])
    expect(row2.duration_days).toBeNull()
  })

  it('omits start_date when the document has no date so the database default applies', async () => {
    const [row] = await run([{ name: 'X' }], deps(), null)
    expect('start_date' in row).toBe(false)
  })

  it('skips blank or non-string names, tolerates junk input, and caps the count', async () => {
    expect(await run([{ name: '  ' }, { name: 5 }, null, {}])).toEqual([])
    expect(await run(null)).toEqual([])
    expect(await run('nope')).toEqual([])
    const many = Array.from({ length: 50 }, (_, i) => ({ name: `Med${i}` }))
    expect(await run(many)).toHaveLength(30)
  })

  it('degrades to unresolved when the database errors, rather than throwing', async () => {
    const d = deps({ findExact: vi.fn().mockRejectedValue(new Error('db down')) })
    const [row] = await run([{ name: 'Dolo 650' }], d)
    expect(row.resolution_source).toBe('unresolved')
  })

  it('never emits an active row', async () => {
    const rows = await run([{ name: 'A' }, { name: 'B' }], deps({ findExact: vi.fn().mockResolvedValue(dolo) }))
    expect(rows.every(r => r.status === 'pending')).toBe(true)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/ingest.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement**

Create `src/lib/meds/ingest.js`:

```js
import { resolveBrand } from './salt-resolver'
import { parseFrequency } from './frequency'

/**
 * Turns the medicines OCR found on a prescription into `pending` suggestions.
 * Prescriptions are not trusted as a source of truth (handwriting), so these
 * rows never count in a check until the user confirms them. Resolution here is
 * database-only; a name that is not an exact or strong match stays unresolved.
 */

const FOOD = new Set(['before', 'after', 'with'])
const MAX_ROWS = 30

export async function buildPendingRows(medications, { deps, base, docDate }) {
  const list = Array.isArray(medications) ? medications.slice(0, MAX_ROWS) : []
  const rows = []

  for (const med of list) {
    const name = typeof med?.name === 'string' ? med.name.trim() : ''
    if (!name || name.length > 200) continue

    const resolution = await resolveBrand(name, deps)
    const resolved = resolution.status === 'resolved'
    const freq = parseFrequency(med.frequency)
    const dose = typeof med.dosage === 'string' ? med.dosage.trim().slice(0, 100) : ''

    const row = {
      ...base,
      raw_name: name,
      brand_id: resolved ? resolution.brand.id : null,
      resolution_source: resolved ? resolution.source : 'unresolved',
      resolution_confidence: resolved ? resolution.confidence : 0,
      dose_text: dose || null,
      frequency_code: freq.parsed ? freq.code : null,
      frequency_per_day: freq.parsed ? freq.perDay : null,
      food_relation: FOOD.has(med.food_relation) ? med.food_relation : null,
      duration_days: Number.isInteger(med.duration_days) && med.duration_days >= 1 && med.duration_days <= 3650
        ? med.duration_days : null,
      status: 'pending',
      entry_source: 'ocr',
    }
    if (docDate) row.start_date = docDate
    rows.push(row)
  }

  return rows
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/lib/meds/ingest.test.js`
Expected: PASS.

- [ ] **Step 5: Extend the prompts and the route**

In `src/app/api/process-document/route.js`:

1. Use the Edit tool with `replace_all: true` to replace the line (it appears twice, once in `buildTextPrompt` and once in `VISION_PROMPT`):
   `  "medications": [{ "name": string, "dosage": string }],`
   with:
   `  "medications": [{ "name": string, "dosage": string, "frequency": string | null, "duration_days": number | null, "food_relation": "before" | "after" | "with" | null }],`
2. Add to the imports:
```js
import { makeDbDeps } from '@/lib/meds/db-deps'
import { buildPendingRows } from '@/lib/meds/ingest'
import { dropDuplicateOpenRows } from '@/lib/meds/review'
```
3. Immediately before the line `  // ── 11. Return success ─────…` insert:
```js
  // ── 10b. Suggest medicines for review ────────────────────────────────────
  // Never fails the upload: the document is already saved at this point.
  let suggestedMedications = 0
  if (extractedDoc.doc_type === 'prescription') {
    try {
      const candidates = await buildPendingRows(extractedDoc.extracted_data?.medications, {
        deps: makeDbDeps(supabaseAdmin),
        base: { user_id: userId, patient_id: patientId, document_id: documentId },
        docDate: safeDate,
      })
      const { data: open } = await supabaseAdmin
        .from('patient_medications').select('brand_id,raw_name,status')
        .eq('patient_id', patientId).in('status', ['pending', 'active'])
      const { keep } = dropDuplicateOpenRows(candidates, open ?? [])
      if (keep.length > 0) {
        const { error: suggestError } = await supabaseAdmin.from('patient_medications').insert(keep)
        if (suggestError) throw suggestError
        suggestedMedications = keep.length
      }
    } catch (err) {
      console.error('[process-document] medication suggestions failed:', err.message)
    }
  }

```
4. In the final `NextResponse.json({ … })` add the field `suggested_medications: suggestedMedications,` after `summary`.

- [ ] **Step 6: Run the suite, then commit**

Run: `npx vitest run`
Expected: PASS.

```bash
git add src/lib/meds/ingest.js src/lib/meds/ingest.test.js src/app/api/process-document/route.js
git commit -m "feat: suggest pending medicines from uploaded prescriptions" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 12: Strip evaluation scorer and report script

**Files:**
- Create: `src/lib/meds/strip-eval.js`, `src/lib/meds/strip-eval.test.js`
- Create: `scripts/eval-strips.mjs`
- Create: `docs/eval/strips/README.md`

**Interfaces:**
- Consumes: `printedSaltName`, `toMg`, `compareSalts`, `verifyStrip`, `lookupName` (Task 2); `normalizeBrandName`; `parsePrinted`, `STRIP_PROMPT` (Task 8); `resolveBrand`; `makeDbDeps`.
- Produces: `scoreStrip(truth, printed, verification): Score` and `summarise(scores): Summary`; `npx vite-node scripts/eval-strips.mjs <photoDir> <groundTruth.json>` writes `docs/eval/strips/report.md`.
  - `truth = { file, brand, salts: [{ name, mg }] }`
  - `Score = { file, readable, brandRead, compositionRead, outcome }`
  - `Summary = { total, readable, brandRead, compositionRead, outcomes: Record<string, number>, rates: { readable, brandRead, compositionRead, verified } }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/meds/strip-eval.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { scoreStrip, summarise } from './strip-eval'

const truth = { file: 'dolo.jpg', brand: 'Dolo 650', salts: [{ name: 'paracetamol', mg: 650 }] }
const printed = (brandName, composition) => ({ brandName, composition })

describe('scoreStrip', () => {
  it('scores a perfect read', () => {
    const s = scoreStrip(truth, printed('DOLO-650', [{ salt: 'Paracetamol IP', strength: 650, unit: 'mg' }]), { outcome: 'verified' })
    expect(s).toEqual({ file: 'dolo.jpg', readable: true, brandRead: true, compositionRead: true, outcome: 'verified' })
  })
  it('scores a wrong strength as a composition miss but a brand hit', () => {
    const s = scoreStrip(truth, printed('Dolo 650', [{ salt: 'Paracetamol', strength: 500, unit: 'mg' }]), { outcome: 'mismatch' })
    expect(s).toMatchObject({ brandRead: true, compositionRead: false })
  })
  it('scores a missing salt and an empty read', () => {
    expect(scoreStrip(truth, printed('Dolo 650', []), { outcome: 'database_only' }).compositionRead).toBe(false)
    const empty = scoreStrip(truth, printed(null, []), { outcome: 'unreadable' })
    expect(empty).toMatchObject({ readable: false, brandRead: false, compositionRead: false })
  })
  it('accepts a unit-converted match', () => {
    const t = { file: 'x.jpg', brand: 'X', salts: [{ name: 'paracetamol', mg: 650 }] }
    expect(scoreStrip(t, printed('X', [{ salt: 'Paracetamol', strength: 0.65, unit: 'g' }]), { outcome: 'verified' }).compositionRead).toBe(true)
  })
})

describe('summarise', () => {
  it('computes rates and an outcome table', () => {
    const scores = [
      { file: 'a', readable: true, brandRead: true, compositionRead: true, outcome: 'verified' },
      { file: 'b', readable: true, brandRead: true, compositionRead: false, outcome: 'mismatch' },
      { file: 'c', readable: false, brandRead: false, compositionRead: false, outcome: 'unreadable' },
      { file: 'd', readable: true, brandRead: false, compositionRead: true, outcome: 'printed_only' },
    ]
    const s = summarise(scores)
    expect(s.total).toBe(4)
    expect(s.outcomes).toEqual({ verified: 1, mismatch: 1, unreadable: 1, printed_only: 1 })
    expect(s.rates).toEqual({ readable: 0.75, brandRead: 0.5, compositionRead: 0.5, verified: 0.25 })
  })
  it('returns zero rates for no photos', () => {
    expect(summarise([]).rates).toEqual({ readable: 0, brandRead: 0, compositionRead: 0, verified: 0 })
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npx vitest run src/lib/meds/strip-eval.test.js`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement the scorer**

Create `src/lib/meds/strip-eval.js`:

```js
import { normalizeBrandName } from './normalize'
import { printedSaltName, toMg, compareSalts } from './strip-verify'

/**
 * Scores one strip read against hand-labelled ground truth. Pure. This is the
 * measurement behind the thesis claim about how often reading a strip and
 * checking it against the database works.
 */

export function scoreStrip(truth, printed, verification) {
  const brandRead =
    Boolean(printed.brandName) &&
    normalizeBrandName(printed.brandName).normalized === normalizeBrandName(truth.brand).normalized

  const printedSalts = printed.composition
    .map(c => ({ name: printedSaltName(c.salt), strengthMg: toMg(c.strength, c.unit) }))
    .filter(s => s.name)
  const truthSalts = truth.salts.map(s => ({ name: printedSaltName(s.name), strengthMg: s.mg ?? null }))
  const compositionRead = printedSalts.length > 0 && compareSalts(printedSalts, truthSalts).length === 0

  return {
    file: truth.file,
    readable: verification.outcome !== 'unreadable',
    brandRead,
    compositionRead,
    outcome: verification.outcome,
  }
}

const rate = (n, total) => (total === 0 ? 0 : Math.round((n / total) * 1000) / 1000)

export function summarise(scores) {
  const total = scores.length
  const count = pick => scores.filter(pick).length
  const outcomes = {}
  for (const s of scores) outcomes[s.outcome] = (outcomes[s.outcome] ?? 0) + 1

  return {
    total,
    readable: count(s => s.readable),
    brandRead: count(s => s.brandRead),
    compositionRead: count(s => s.compositionRead),
    outcomes,
    rates: {
      readable: rate(count(s => s.readable), total),
      brandRead: rate(count(s => s.brandRead), total),
      compositionRead: rate(count(s => s.compositionRead), total),
      verified: rate(count(s => s.outcome === 'verified'), total),
    },
  }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npx vitest run src/lib/meds/strip-eval.test.js`
Expected: PASS.

- [ ] **Step 5: Write the script and the labelling guide**

Create `scripts/eval-strips.mjs`:

```js
// Measures strip reading against hand-labelled photos.
//
//   npx vite-node scripts/eval-strips.mjs <photoDir> <groundTruth.json>
//
// Needs GROQ_API_KEY and the two NEXT_PUBLIC_SUPABASE_* values in .env.local.
// The catalogue tables are public-read, so the anon key is enough.
import fs from 'node:fs'
import path from 'node:path'
import Groq from 'groq-sdk'
import { createClient } from '@supabase/supabase-js'
import { STRIP_PROMPT, parsePrinted } from '../src/lib/meds/strip-read'
import { lookupName, printedSaltName, verifyStrip } from '../src/lib/meds/strip-verify'
import { resolveBrand } from '../src/lib/meds/salt-resolver'
import { makeDbDeps } from '../src/lib/meds/db-deps'
import { scoreStrip, summarise } from '../src/lib/meds/strip-eval'
import { VISION_MODEL } from '../src/lib/groq-models'

const [photoDir, truthFile] = process.argv.slice(2)
if (!photoDir || !truthFile) {
  console.error('Usage: npx vite-node scripts/eval-strips.mjs <photoDir> <groundTruth.json>')
  process.exit(1)
}

// Minimal .env.local reader (vite-node does not load it).
const env = Object.fromEntries(
  fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)
    .filter(l => l.includes('=') && !l.trim().startsWith('#'))
    .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim().replace(/^["']|["']$/g, '')])
)

const groq = new Groq({ apiKey: env.GROQ_API_KEY })
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const deps = makeDbDeps(db)
const truths = JSON.parse(fs.readFileSync(truthFile, 'utf8'))
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

const scores = []
for (const truth of truths) {
  const file = path.join(photoDir, truth.file)
  const mime = MIME[path.extname(file).toLowerCase()]
  if (!mime || !fs.existsSync(file)) { console.error(`skip ${truth.file}: missing or unsupported`); continue }

  const b64 = fs.readFileSync(file).toString('base64')
  let printed
  try {
    const completion = await groq.chat.completions.create({
      model: VISION_MODEL, temperature: 0, response_format: { type: 'json_object' }, reasoning_effort: 'none',
      messages: [{ role: 'user', content: [
        { type: 'text', text: STRIP_PROMPT },
        { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } },
      ] }],
    })
    printed = parsePrinted(JSON.parse(completion.choices[0].message.content.trim()))
  } catch (err) {
    console.error(`${truth.file}: read failed (${err.message}); counted as unreadable`)
    printed = { brandName: null, strengthText: null, composition: [] }
  }

  const dbMatch = printed.brandName
    ? await resolveBrand(lookupName(printed), deps)
    : { status: 'unresolved', brand: null, candidate: null, salts: [] }
  const names = [...new Set(printed.composition.map(c => printedSaltName(c.salt)).filter(Boolean))]
  const known = new Map()
  if (names.length) {
    const { data } = await db.from('salts').select('id,name,max_daily_mg').in('name', names)
    for (const s of data ?? []) known.set(s.name, { saltId: s.id, name: s.name, maxDailyMg: s.max_daily_mg })
  }

  const verification = verifyStrip(printed, dbMatch, known)
  const score = scoreStrip(truth, printed, verification)
  scores.push(score)
  console.log(`${truth.file}: ${score.outcome} brand=${score.brandRead} composition=${score.compositionRead}`)
  await new Promise(r => setTimeout(r, 4000)) // stay under the Groq free-tier rate limit
}

const s = summarise(scores)
const pct = r => `${(r * 100).toFixed(1)}%`
const report = `# Strip reading evaluation

Run: ${new Date().toISOString().slice(0, 10)} · model: \`${VISION_MODEL}\` · photos: ${s.total}

| Measure | Count | Rate |
|---|---|---|
| Strip readable | ${s.readable}/${s.total} | ${pct(s.rates.readable)} |
| Brand name read correctly | ${s.brandRead}/${s.total} | ${pct(s.rates.brandRead)} |
| Printed composition read correctly | ${s.compositionRead}/${s.total} | ${pct(s.rates.compositionRead)} |
| Verified against the database | ${s.outcomes.verified ?? 0}/${s.total} | ${pct(s.rates.verified)} |

## Outcomes

${Object.entries(s.outcomes).map(([k, v]) => `- \`${k}\`: ${v}`).join('\n')}

## Per photo

| Photo | Outcome | Brand read | Composition read |
|---|---|---|---|
${scores.map(x => `| ${x.file} | ${x.outcome} | ${x.brandRead ? 'yes' : 'no'} | ${x.compositionRead ? 'yes' : 'no'} |`).join('\n')}
`
fs.mkdirSync('docs/eval/strips', { recursive: true })
fs.writeFileSync('docs/eval/strips/report.md', report)
console.log('\nWrote docs/eval/strips/report.md')
```

Create `docs/eval/strips/README.md`:

```markdown
# Strip evaluation set

Photographs of real medicine strips with hand-written ground truth, used to measure
how often reading a strip and checking it against the database works.

## Collecting photos

- Photograph the printed side of the strip in ordinary room or daylight, the way a patient would.
- Aim for 30 or more strips: a spread of brands (Dolo, Combiflam, Azithral, Pan, Shelcal…),
  single-ingredient and combination products, foil and bottle labels, a few deliberately poor
  photos (glare, curved foil, slight blur). Poor photos are the point: they show where it fails.
- Keep photos out of git (they are large and may show batch numbers): put them in a local folder.
  Only `ground-truth.json` and `report.md` are committed.

## `ground-truth.json`

One entry per photo, written from the strip itself, not from the app:

    [
      { "file": "dolo650.jpg", "brand": "Dolo 650", "salts": [{ "name": "paracetamol", "mg": 650 }] },
      { "file": "combiflam.jpg", "brand": "Combiflam", "salts": [
        { "name": "ibuprofen", "mg": 400 }, { "name": "paracetamol", "mg": 325 } ] }
    ]

Use `"mg": null` when the strength is not printed in a mass unit (for example `mg/5ml`).

## Running

    npx vite-node scripts/eval-strips.mjs <photoDir> docs/eval/strips/ground-truth.json

This calls the real vision model (about one request per four seconds) and writes
`docs/eval/strips/report.md` with the readable, brand-read, composition-read and verified rates.
```

- [ ] **Step 6: Run the suite, then commit**

Run: `npx vitest run`
Expected: PASS.

```bash
git add src/lib/meds/strip-eval.js src/lib/meds/strip-eval.test.js scripts/eval-strips.mjs docs/eval/strips/README.md
git commit -m "feat: strip reading evaluation scorer and report script" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Apply to the live project, verify end to end, update the docs

This task is performed with the user: the live database is theirs, and strip photos must be real.

**Files:**
- Modify: `docs/PROJECT-ROADMAP.md` (M4 and M5 status)
- Modify: memory file `medication-engine-current-state.md` (state, next steps)

- [ ] **Step 1: Give the user migration 005 to paste**

Copy `db/migrations/005_medication_entry.sql` to `C:\Users\Afraaz Hashmi\Desktop\supabase-paste\005.sql` and onto the clipboard (`Set-Clipboard`). Ask the user to paste it into the Supabase SQL editor and run it. Then ask them to run:

```sql
select
  (select count(*) from information_schema.columns
     where table_name = 'patient_medications'
       and column_name in ('verification','custom_composition','strip_photo_path','reminder_times','reminders_enabled','prescribed_by')) as new_columns,
  (select count(*) from pg_proc where proname in ('match_brands','search_medicines')) as functions,
  (select count(*) from pg_indexes where indexname = 'pm_one_open_row') as open_row_index;
```

Expected: `6 | 2 | 1`. If the editor reports an error, paste it back; do not continue.

- [ ] **Step 2: Check that patients are protected by row level security**

The routes rely on RLS to stop one user reading another's patient. Ask the user to run:

```sql
select tablename, policyname, cmd, qual from pg_policies
where tablename in ('patients','documents','patient_medications') order by tablename;
```

Expected: `patients` has a policy whose `qual` restricts rows to the owner (for example `(auth.uid() = user_id)`). **If `patients` has no such policy, stop**: a signed-in user could open another patient's medicines by id. Fix by adding the missing policy or by changing `ownsPatient` to also filter on the owning column, and re-run the suite before continuing.

- [ ] **Step 3: Run the whole suite and a production build**

Run: `npx vitest run`
Expected: all green (153 earlier tests plus the new ones).

Run: `npx next build`
Expected: build completes with no errors (warnings about unrelated files are fine). Fix anything it reports before continuing.

- [ ] **Step 4: End-to-end walkthrough with real data**

Run `npm run dev`, sign in (Google or the demo account), choose a patient, open **Medicines**. Check each item and note the result:

1. **Type and pick:** search `dolo`, pick `Dolo 650`, enter `BD` and "after food", Add to tray. The tray shows "1 medicine ready to save" and the preview shows "Checking…" then a result.
2. **Second medicine, then preview:** search `combiflam`, add it with `BD`. The preview now shows a **Same ingredient in more than one medicine** finding for paracetamol, labelled "(not yet saved)".
3. **Applies to all:** set 5 days and a doctor name; Save all. Both medicines appear under Active with "until <date>" and the doctor is stored; the Checks panel shows the finding; Today shows doses at the expected times.
4. **Duplicate protection:** add `Dolo 650` again to a new tray and save. Expected: the preview lists it as already on the list and Save all is disabled; if forced, the API answers 409 and nothing is saved.
5. **Generic salt:** search `paracet`, pick the generic, enter 500; the card shows "Generic ingredient". Add and save; it takes part in the paracetamol finding.
6. **Not identified:** type gibberish and choose "Add … as not identified". The row is saved, marked "left out of checks", and listed under "Not included in these checks".
7. **Strip scan, good photo:** photograph a real Dolo/Combiflam strip (Scan strip or Upload photo). Expected: a card with the printed brand, the "Matches database" badge, composition text. Add and save.
8. **Strip scan, bad photo:** upload a blurry photo and a photo of something that is not a medicine. Expected: the "could not read that strip" message and no card.
9. **Mismatch:** if a strip's strength differs from the database (or edit a copy of a photo's caption), the card must show the disagreement list and a choice, and the printed option must be disabled if any printed ingredient is unknown.
10. **Reminders:** on an active medicine tick **Remind me**. Times appear from the schedule; change one and leave the field; reload the page. The times persist.
11. **Stop:** Stop a medicine; it leaves Active and the findings update.
12. **Prescription suggestions:** upload a prescription image with 2–3 medicines from the dashboard. Open **Medicines**: they appear under **Review these**, are not in Checks, and "I'm taking this" / "Confirm all" moves them to Active. Uploading the same prescription again adds no duplicates.
13. **Phone width and dark mode:** repeat a quick pass at ~390 px width and in dark mode; nothing overflows horizontally.

Record any failure and fix it (with a test if it is in a pure module) before continuing.

- [ ] **Step 5: Collect the evaluation photos**

Ask the user to photograph at least 30 strips as described in `docs/eval/strips/README.md`, write `docs/eval/strips/ground-truth.json`, and run `npx vite-node scripts/eval-strips.mjs <photoDir> docs/eval/strips/ground-truth.json`. Commit `ground-truth.json` and `report.md` (not the photos). This is the measured result for the supervisor; if the rates are poor, report them honestly and note the failure cases rather than tuning the ground truth.

- [ ] **Step 6: Update the roadmap and project memory**

In `docs/PROJECT-ROADMAP.md`, mark **M4** and **M5** as built with the date, change the M4 description to mention strip scanning and typed entry as the primary inputs and prescription OCR as suggestions, and add one line under the evaluation milestone pointing to `docs/eval/strips/report.md`. Update the memory file `medication-engine-current-state.md`: M4–M5 done and applied (migration 005 date), what remains (M6 voice, M7 push and PWA, M8 doctor confirmation, interaction rule sourcing, CDCI licence region question), and the evaluation rates.

- [ ] **Step 7: Commit and ask before pushing**

```bash
git add docs/PROJECT-ROADMAP.md docs/eval/strips
git commit -m "docs: record M4-M5 as built and add the strip evaluation" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```

Do not push without asking. Pushing the branch updates pull request #1 (it does not deploy); merging `main` triggers a production deploy and is the user's decision.

