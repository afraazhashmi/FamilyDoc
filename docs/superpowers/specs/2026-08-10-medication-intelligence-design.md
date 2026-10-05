# Medication Intelligence Engine — Design

**Date:** 2026-08-10
**Status:** Approved for planning
**Scope:** Phase 1 — salt resolution, interaction detection, scheduling, voice entry, PWA

---

## 1. Problem

FamilyDoc extracts medications from prescription images but does nothing with them. A family
member holding prescriptions from a GP and a dentist has no way to know the two overlap.

The specific Indian failure mode is **duplicate salts across brands**. Dolo 650 is paracetamol.
Combiflam is ibuprofen + paracetamol. A patient given both is taking paracetamol from two
sources without knowing it. Fixed-dose combinations (FDCs) are far more prevalent in India than
in the US or EU, which makes this both more common and harder to spot by name alone.

Goals for phase 1:

1. Resolve Indian trade names to active salts.
2. Detect duplicate salts and known interactions across a patient's **currently active** medicines.
3. Produce a daily schedule that honours prescribed frequency and required time gaps.
4. Accept medication input by voice as well as OCR and typing.
5. Ship as an installable PWA with a morning schedule digest.

---

## 2. Non-goals

- **Doctor-facing portal.** Deferred to phase 2 (see §14). Phase 1 only builds the socket.
- **Per-dose push reminders.** Deferred to phase 1.5 (see §11).
- **Changing doses or frequencies.** The system never alters what was prescribed (see §9).
- **Clinical decision support.** This is a consumer information tool, not a CDSS.
- **ABDM / ABHA integration.** Tracked as a spike (see §16).

---

## 3. Research findings

These invalidate parts of the original brief and shape the design.

**The NLM RxNav Drug Interaction API was discontinued on 2 January 2024.** Its sources were
ONCHigh (expert-curated high-priority pairs) and DrugBank (now commercial-only). The rest of
RxNav — RxNorm normalisation, RxClass — remains operational and is usable for naming, but there
is no free NLM endpoint returning pairwise interactions. Any design depending on it is dead on
arrival.

**RxNorm does not cover Indian brands.** It is a US formulary. Dolo 650, Combiflam, Zerodol-SP
do not resolve. The *salts* do (paracetamol → acetaminophen). Brand→salt must therefore be local
data; only salt-level lookups can use external sources.

**India is not a greenfield.** ABDM has issued ~848M ABHA IDs with 82.69 crore records linked as
of January 2026. HPR registration is mandatory for issuing ABDM-signed prescriptions. Practo Ray,
Eka Care (ABDM-recognised, ships an ambient AI scribe), HealthPlix and TatvaCare already sell
e-prescribing to Indian clinics. A doctor-facing prescribing UI is a contested market; the
reconciled patient medication list is not.

**A National Drug Registry launched 29 June 2026** under ABDM, built on SNOMED CT, searchable by
brand name, generic name, active substance and manufacturer, reportedly with open APIs. If usable
it substantially replaces our seeded brand table. Treated as an unproven spike (§16), not a
dependency.

**International precedent is the shared medication record, not the doctor portal.** Denmark's
Fælles Medicinkort (FMK), live since 2009, has processed 500M+ prescriptions and is integrated by
~40 systems — hospital EHRs, GP systems, municipal care records, pharmacies, dentists. Norway,
Sweden, Denmark and Finland are converging on shared medication lists. The durable asset is the
reconciled per-patient list that many systems write into. This design adopts that model.

---

## 4. Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Runtime | Next.js API routes, not Python/FastAPI | Existing working pipeline; a sidecar duplicates auth and deploy for no gain |
| Interaction data | Curated table seeded from ONC High Priority + duplicate-salt logic | RxNav is dead; deterministic and testable; no hallucination in medical output |
| Brand→salt | Seeded table + trigram match + LLM fallback, cached | No complete free Indian source; LLM covers the long tail with provenance |
| Check scope | All currently-active meds per patient | Only scope that catches cross-doctor duplication, the actual harm |
| Scheduler authority | Translate frequency to clock times, apply separation; never alter dose | Altering a regimen is practising medicine |
| Fuzzy matching | Postgres `pg_trgm` | Already on Postgres; no `rapidfuzz` equivalent needed |
| Speech-to-text | Groq `whisper-large-v3-turbo` | Web Speech API has poor Indian-brand accuracy, no Firefox support, no vocabulary biasing |
| Delivery | PWA on the existing Next.js app | ~95% Android market; ships in days; API routes reusable if React Native later |
| Reminders | Daily digest only | Vercel Hobby permits daily crons only; per-dose needs ≥15min granularity |
| Tests | Vitest | No test infrastructure exists; JS-native equivalent of the requested pytest |

---

## 5. Architecture

Split by **cost and volatility**. The two halves have opposite characteristics:

| Stage | Cost | Volatility | Strategy |
|---|---|---|---|
| Brand → salt | Expensive (LLM fallback) | Immutable — Dolo 650 is paracetamol forever | Resolve once at write, cache in `brands` |
| Interactions + schedule | Cheap (pure functions) | Volatile — changes as courses start and end | Compute fresh on every read |

Consequences: no external calls on the read path; no stale stored verdicts; the deterministic
core is unit-testable without a database or network; and a brand resolved for one patient is an
instant cache hit for the next.

---

## 6. Data model

Requires `CREATE EXTENSION IF NOT EXISTS pg_trgm;`

Reference tables (`salts`, `brands`, `brand_salts`, `interaction_rules`) are global, public-read,
service-role-write. `patient_medications` and `push_subscriptions` are per-user with RLS, matching
the existing `patients` / `documents` pattern.

```sql
create table salts (
  id            uuid primary key default gen_random_uuid(),
  name          text not null unique,          -- canonical, lowercase: 'paracetamol'
  synonyms      text[] not null default '{}',  -- {'acetaminophen'}
  rxcui         text,                          -- optional, for future RxNorm linkage
  max_daily_mg  numeric,                       -- ceiling for duplicate-dose findings
  created_at    timestamptz not null default now()
);

create table brands (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,              -- display: 'Dolo 650'
  normalized_name  text not null unique,       -- match key: 'dolo 650'
  manufacturer     text,
  cdci_id          text unique,                -- CDCI brand identifier; null for seed/llm rows
  dose_form        text,                       -- 'oral tablet', 'powder for solution for injection'
  source           text not null check (source in ('seed','cdci','llm','user_confirmed')),
  confidence       numeric not null default 1.0 check (confidence between 0 and 1),
  verified_at      timestamptz,
  created_at       timestamptz not null default now()
);
create index brands_trgm_idx on brands using gin (normalized_name gin_trgm_ops);

create table brand_salts (
  brand_id     uuid not null references brands(id) on delete cascade,
  salt_id      uuid not null references salts(id) on delete restrict,
  strength_mg  numeric,
  unit         text not null default 'mg',
  primary key (brand_id, salt_id)
);

create table interaction_rules (
  id                uuid primary key default gen_random_uuid(),
  salt_a_id         uuid not null references salts(id) on delete cascade,
  salt_b_id         uuid not null references salts(id) on delete cascade,
  severity          text not null check (severity in ('major','moderate','minor')),
  mechanism         text not null,
  clinical_advice   text not null,
  separation_hours  numeric,                   -- non-null feeds the scheduler
  source_ref        text not null,             -- e.g. 'ONC High Priority'
  created_at        timestamptz not null default now(),
  constraint rule_pair_ordered check (salt_a_id < salt_b_id),
  unique (salt_a_id, salt_b_id)
);

create table patient_medications (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users(id) on delete cascade,
  patient_id             uuid not null references patients(id) on delete cascade,
  document_id            uuid references documents(id) on delete set null,

  raw_name               text not null,        -- exactly as captured: 'Tab. Dolo-650'
  brand_id               uuid references brands(id) on delete set null,
  resolution_source      text not null check (resolution_source in
                           ('seed','cdci','llm','user_confirmed','unresolved')),
  resolution_confidence  numeric not null default 0 check (resolution_confidence between 0 and 1),

  dose_text              text,                 -- '1 tablet'
  frequency_code         text,                 -- 'BD' | 'TDS' | '1-0-1' | 'SOS'
  frequency_per_day      int,
  food_relation          text check (food_relation in ('before','after','with')),

  start_date             date not null default current_date,
  duration_days          int,
  end_date               date generated always as (start_date + duration_days) stored,
  status                 text not null default 'active'
                           check (status in ('active','completed','stopped')),
  entry_source           text not null check (entry_source in
                           ('ocr','voice','manual','doctor','pharmacy','abdm')),
  created_at             timestamptz not null default now()
);
create index pm_patient_active_idx on patient_medications (patient_id, status);

create table push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  timezone    text not null default 'Asia/Kolkata',
  created_at  timestamptz not null default now()
);
```

**Missing duration policy.** Indian prescriptions frequently omit duration. A row with
`duration_days IS NULL` has no end date and would otherwise stay active forever. Policy: treat it
as active but surface it in the UI as *"duration unknown — confirm"*, and drop it from the active
set **30 days after `start_date`** unless the user confirms a duration. Dropping it silently is
unsafe; keeping it forever is noise.

**Active-medication predicate** — encodes that policy directly:

```sql
status = 'active'
and (
  (end_date is not null and end_date >= current_date)
  or (duration_days is null and start_date >= current_date - interval '30 days')
)
```

`end_date` is a stored generated column; `date + integer` is immutable in Postgres so this is
legal. It is null exactly when `duration_days` is null, which is the case the second branch covers.

`entry_source` is the provenance socket. Nothing in phase 1 reads it beyond display; it exists so
phase 2 doctor confirmation is an INSERT rather than a migration.

---

## 7. Module boundaries

```
src/lib/meds/
  normalize.js       PURE   'Tab. Dolo-650' → { base: 'dolo', strength: 650 }
  frequency.js       PURE   'BD' | '1-0-1' → { perDay, slots }
  interactions.js    PURE   (meds, rules) → findings[]
  scheduler.js       PURE   (meds, rules, prefs) → { doses, asNeeded, conflicts }
  salt-resolver.js   I/O    cache → trigram → Groq → unresolved

src/app/api/
  patients/[id]/medications/route.js   GET list · POST add
  patients/[id]/review/route.js        GET findings + schedule
  medications/[id]/route.js            PATCH confirm · stop · edit
  voice/transcribe/route.js            POST audio → text
  cron/daily-digest/route.js           GET (cron-triggered) morning push

src/app/patients/[id]/meds/page.js     UI
```

Four of five lib modules are pure: no database, no network, no clock reads except an injected
`now`. All medical logic lives in those four. `salt-resolver.js` is the only one doing I/O and is
therefore the only one requiring mocks.

---

## 8. Resolution pipeline

Every input source produces a raw string and converges here. Nothing downstream knows the source.

```
raw → normalize → exact → trigram → LLM → unresolved
```

1. **normalize** — lowercase; strip punctuation and hyphens; collapse whitespace; drop form words
   (`tab`, `tablet`, `cap`, `syp`, `inj`); split trailing strength.
2. **exact** on `brands.normalized_name` → `confidence 1.0`, source as stored.
3. **trigram** via `similarity()` against the GIN index:
   - `>= 0.85` → auto-accept
   - `0.45 – 0.85` → candidate returned; **user must confirm** before it counts
   - `< 0.45` → fall through
4. **Groq fallback** — strict JSON (`response_format: json_object`) asking for the active salts and
   strengths of the named Indian brand. Cached into `brands` as `source='llm', confidence=0.5`,
   with `brand_salts` rows. Coverage compounds across users.
5. **unresolved** — retained in the list, flagged in the UI, and **excluded from interaction
   checks**. Never silently guessed.

User confirmation of a fuzzy or LLM match promotes the row to `user_confirmed`, `confidence 1.0`,
and stamps `verified_at`. Phase 2 doctor confirmation uses this same promotion path.

---

## 9. Interaction engine

`checkInteractions(meds, rules) → findings[]` — pure. The route loads both arguments.

**`duplicate_salt`** — intersect resolved salts across medicines. Where a salt appears in ≥2
medicines, compute combined daily exposure as `Σ (strength_mg × frequency_per_day)` and compare
to `salts.max_daily_mg`.

> Worked example: Dolo 650 TDS = 1950mg paracetamol. Combiflam BD = 650mg paracetamol.
> Combined 2600mg/day against a 4000mg ceiling — surfaced as `moderate`. Raising Dolo to QID
> gives 3250mg; adding a third source breaches the ceiling and becomes `major`.

Severity: `major` if over ceiling, `moderate` if duplicated below it.

**`interaction`** — pairwise lookup against `interaction_rules` over distinct salt pairs, with
pairs canonically ordered to match the table constraint. Severity taken from the rule.

**`unverified_input`** — an explicit finding listing medicines that are unresolved or
LLM-resolved, so an incomplete check never looks like a clean one.

Every finding carries: `type`, `severity`, `salts[]`, `medications[]` (**raw names** — users
recognise "Combiflam", not "ibuprofen"), `mechanism`, `advice`, `source_ref`, and `confidence`.

**Invariant — confidence propagation.** A finding's confidence is the minimum of its contributing
medicines' `resolution_confidence`. A finding is never rendered as more certain than its inputs;
where either drug came from an LLM guess it renders as *"based on unverified composition"*.

Sort order: duplicates first (most actionable), then `major` → `moderate` → `minor`.

---

## 10. Scheduler

`buildSchedule(meds, rules, prefs) → { doses[], asNeeded[], conflicts[] }` — pure and
deterministic given the same inputs, therefore snapshot-testable.

**Preferences in phase 1 are hardcoded constants, not stored:** wake 07:00, sleep 23:00, meals
08:00 / 13:00 / 20:00. `prefs` is a function parameter so tests can vary it and so a preferences
table can be added later without touching the scheduler. No user-facing editing in phase 1.

1. **Expand frequency.** `OD→1, BD→2, TDS→3, QID→4`. Positional `1-0-1` maps to
   morning + night per the Indian morning-afternoon-night convention. **`SOS` is never
   scheduled** — it goes to `asNeeded`.
2. **Anchor to meals** where `food_relation` is set: `before` → meal −30min, `after` → meal
   +30min, `with` → meal time. Unanchored doses distribute evenly across waking hours.
3. **Apply separation.** For any pair with `separation_hours`, if two doses fall within that gap,
   shift the lower-priority dose later. Food-anchored doses are fixed; unanchored doses move.
   Never earlier than wake, never past sleep.
4. **Explain every shift.** A moved dose carries `reason`, e.g. *"moved 4h from levothyroxine —
   calcium reduces absorption"*. A schedule that silently differs from the prescription is worse
   than no schedule.
5. **Emit conflicts.** If separation cannot be satisfied within waking hours, emit a `conflict`
   for the user to raise with their doctor rather than degrading the schedule quietly.

**Invariant — regimen immutability.** The scheduler writes clock times only. `dose_text`,
`frequency_per_day` and `food_relation` are read-only inputs. This is asserted directly in tests.

---

## 11. Voice entry

Browser `MediaRecorder` → webm/opus blob → `POST /api/voice/transcribe` → Groq
`whisper-large-v3-turbo` with an initial prompt priming pharma vocabulary and common Indian brand
names → transcript → §8 resolver.

**Voice never auto-saves.** It always renders a confirmation chip showing the resolved brand and
its salts before writing. Speech errors are silent in a way typing errors are not, and a misheard
drug name produces a wrong interaction verdict.

Rows are written with `entry_source = 'voice'`.

---

## 12. PWA and daily digest

**Phase 1 PWA:** web app manifest, service worker, home-screen install, offline-readable
medication list and today's schedule.

**Daily digest:** Vercel Hobby permits daily crons only, and fires them anywhere within the
scheduled hour — acceptable for a digest, unusable for per-dose reminders. One cron at 07:00 IST
iterates users with active medications, builds each patient's schedule, and sends a single
summary push via `web-push` with VAPID keys.

India is a single timezone; `push_subscriptions.timezone` defaults to `Asia/Kolkata` and exists so
this doesn't need reworking later.

**Deferred to phase 1.5:** per-dose reminders, which need ≥15-minute cron granularity — either
Vercel Pro or an external scheduler such as Upstash QStash.

---

## 13. API and UI

| Route | Method | Purpose |
|---|---|---|
| `/api/patients/[id]/medications` | GET | Active medication list |
| `/api/patients/[id]/medications` | POST | Add via manual or voice entry |
| `/api/patients/[id]/review` | GET | Findings + schedule (main read) |
| `/api/medications/[id]` | PATCH | Confirm match · stop course · edit |
| `/api/voice/transcribe` | POST | Audio → transcript |
| `/api/cron/daily-digest` | GET | Cron-triggered morning push |

Auth follows the existing pattern: `Authorization: Bearer <jwt>` verified via the anon client.
Per-user tables are queried with the caller's JWT so RLS filters them; service-role is used only
for reference-table writes (LLM-resolved brand caching) and the cron job.

**`/api/cron/daily-digest` is the exception** — it has no user JWT and runs with service-role
across all users. It must verify a `CRON_SECRET` bearer token (set as a Vercel environment
variable and sent automatically by Vercel Cron) and reject anything else. Without that it is an
unauthenticated endpoint that can be made to blast push notifications to every user.

`process-document` is extended to capture `frequency`, `duration_days` and `food_relation` per
medication, then resolve each and insert `patient_medications` rows with `entry_source = 'ocr'`.
This is required work — the current prompt captures only `{name, dosage}`.

**UI — `/patients/[id]/meds`**, following the existing design system (sky/teal, `rounded-2xl`,
`easeOut` 200–350ms, `cn()`, inline SVGs, all four UX states):

- Active medications, each showing a resolution badge
- **"Needs confirmation" section** for fuzzy and LLM matches — the highest-value element on the
  page, since it converts low-trust data into high-trust data
- Findings panel, duplicates first, severity-coloured to the existing red / amber / emerald convention
- Today's schedule timeline with shift reasons shown inline
- Add medicine — type or microphone

A new route deliberately avoids `dashboard/page.js`, already 699 lines and carrying four
concerns.

---

## 14. Safety requirements

Non-negotiable, and verified in review:

1. Persistent disclaimer: informational only, not medical advice.
2. Findings are phrased as *"discuss with your doctor"*. The system **never** instructs a user to
   stop, start, or change a medication.
3. Every finding displays its provenance and confidence (§9 invariant).
4. Unresolved medicines are visibly marked as excluded from checking.
5. The scheduler never alters dose or frequency (§10 invariant).
6. Voice input always requires confirmation before writing (§11).

---

## 15. Testing

Vitest, added to the project (no test infrastructure currently exists).

| Suite | Cases |
|---|---|
| `normalize` | Form-word stripping, hyphen/case variants, strength splitting |
| `frequency` | `1-0-1`, OD/BD/TDS/QID, SOS exclusion, malformed input |
| `interactions` | Combiflam+Dolo FDC overlap; ceiling breach vs under-ceiling; no false positives on distinct salts; confidence propagation from LLM-resolved inputs |
| `scheduler` | Meal anchoring; separation shifting; conflict emission; **dose/frequency invariance** |
| `salt-resolver` | Normalisation cases and trigram thresholds, with I/O mocked |

The four pure modules carry the medical logic and therefore carry the tests.

---

## 16. Phase 2 socket and open spikes

**Phase 2 — doctor confirmation.** Not a portal. The patient uploads as today; OCR produces a
draft; the app issues a short-lived link or QR the doctor taps once to confirm or correct on their
own phone — no signup, no EMR migration. Doctors review a pre-filled list rather than typing a
prescription, which is a far easier ask than displacing Practo or Eka Care. Every confirmation
promotes rows to `user_confirmed` and permanently improves the shared `brands` table. It degrades
gracefully: no confirmation simply leaves the data at OCR grade.

Phase 1 builds the socket — `entry_source`, `resolution_source`, and the confirmation promotion
path — so this is additive.

**Spike A — ABDM National Drug Registry.** Half a day. Determine whether the June 2026 registry
exposes publicly usable APIs for brand→composition lookup. If it does, it becomes the primary
resolution source and the seeded table drops to a fallback, shrinking the LLM path substantially.
Run this before seeding the full brand table.

**Spike B — seed data sourcing.** The ONC High Priority interaction list is public and remains the
basis for `interaction_rules`. The initial `brands` seed (~300 most-prescribed Indian brands)
needs a sourcing decision pending Spike A's outcome.

## 17. Brand catalogue source (CDCI)

*Added 2026-10-06, after M0–M3 were built.*

The 40 hand-verified seed brands prove the engine; they are not a catalogue. The brand → salt
table is filled from the **Common Drug Codes for India (CDCI) Flat Files Package**, published by
the National Resource Centre for EHR Standards (NRCeS) at C-DAC Pune, the body that also built
the ABDM Drug Registry. It is distributed under CC BY 4.0 for use within India (attribution
text in `docs/DATA-SOURCES.md`).

**Why this source.** The ABDM registry's JSON API requires credentials we do not hold. The
Kaggle "Extensive A-Z Medicines Dataset" was evaluated and rejected: it stores at most two
ingredients per product (6,356 products whose names list three or more strengths are
truncated) and 477 names carry conflicting compositions. CDCI links each brand to a generic
whose name lists every ingredient, and the release downloaded on 2026-10-06 (files dated 31 August 2026) holds 93,911 brands, 10,305
generics and 3,283 substances.

**What is loaded.** One `brands` row per CDCI brand (`source 'cdci'`, `confidence 0.95`), one
`brand_salts` row per ingredient, and a `salts` row for every distinct ingredient. Ingredient
names are mapped onto the seed vocabulary (`acetaminophen` → `paracetamol`) and stripped of
counter-ions (`pantoprazole sodium` → `pantoprazole`) so loaded brands meet the existing
interaction rules. Brands whose generic is missing or does not parse completely are skipped
and counted, never loaded with partial salts. A CDCI brand whose `normalized_name` already
exists is not inserted: hand-verified seed brands win. For the 2026-10-06 download the loader
builds 92,999 of 93,911 brands (99.0%); 29 of those share a name with a seed brand, so 92,970
are inserted. 14 brands have no generic record, 64 have a generic that does not parse, and 834
are exact duplicates.

**Ambiguous names.** A fresh review found that CDCI reuses one brand name (and one first
strength) for different medicines: "Seradol 10" is haloperidol in one record and serrapeptase
in another, and "Ramcor H 12.5" exists with ramipril 5 mg and 2.5 mg. The loader therefore
compares the full set of salts and strengths of every product sharing a key. If the oral
products disagree, none of them keeps the plain key; each is stored under a name that carries
its own ingredients (`seradol 10 haloperidol 10`). A lookup then falls through to a
confirmation prompt instead of silently returning whichever record has the lowest identifier.
For the 2026-10-06 download, 958 keys covering 1,998 brands are ambiguous. Every stored name
is passed through `normalizeBrandName`, so it is exactly what the resolver would produce for
the same text.

**Strength policy.** Only plain mass units become `strength_mg`. Concentrations, international
units and percentages load with a null strength and their raw unit, so the engine reports
unknown exposure rather than a wrong figure (about one composition in five).

**Known limits.**
- CDCI holds no interaction severity data: only 321 of 10,305 generics carry a free-text
  "Interaction with Drugs" note at drug-class level. Interaction rules and daily ceilings stay
  hand-curated, and their source labels remain to be verified.
- A strength-less name ("Tab Crocin") matches several strengths by trigram similarity. The
  resolver never auto-accepts a fuzzy match when the query names no strength but the matched
  brand has one (`strengthMissing`), nor when the two strengths differ (`strengthMismatch`);
  both return `needs_confirmation`. A garbled strength ("Dolo 65O") is treated the same way.
  The cost is more confirmation prompts, which is the intended bias for a safety tool.
- Names written in micrograms ("Alprax 250 mcg") are keyed on the number as printed, so a
  prescription saying "Alprax 0.25" does not match exactly and falls back to a confirmation.
- Loaded salts have no `max_daily_mg` (null) except the 39 curated ones. Duplicate detection
  still works without a ceiling; the over-the-limit escalation does not.
- CDCI states no warranty of accuracy, and every licence status is `UNKNOWN`.
