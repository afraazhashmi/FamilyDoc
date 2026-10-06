# Medication Entry, Verification and Review (M4–M5) — Design

**Date:** 2026-10-07
**Status:** Draft for review
**Builds on:** `2026-08-10-medication-intelligence-design.md` (the engine, M0–M3, already built)
**Supersedes in that spec:** §8's "prescription OCR is the main input", §11/§12 scope for this milestone, and §13's route list. Everything else in that spec stands.

---

## 1. Purpose

A family member keeps a patient's prescriptions and lab reports in FamilyDoc (already live). After
buying medicines they add each one to the patient's profile, and FamilyDoc:

1. records the medicine with its **active salts, verified against our database**;
2. lets them set up **reminder times** for it;
3. checks **all of the patient's active medicines together** for duplicate salts and known
   interactions.

**Why strips, not prescriptions.** OCR of handwritten prescriptions is not accurate enough to be a
source of truth. Indian medicine strips print the composition ("Each uncoated tablet contains
Paracetamol IP 650 mg"), so the printed salts can be cross-checked against the CDCI catalogue.
Prescription extraction stays, demoted to suggestions the user confirms.

**Success criteria**

- A user can add a medicine by strip photo, by typing, or by confirming a prescription suggestion,
  and every path ends on the same confirmation card.
- Every saved medicine shows how its composition was established (verified / printed only /
  user-chosen / unresolved).
- The review page shows findings across all active medicines, computed fresh on each read.
- Each strip scan records its verification outcome, so a **printed-vs-database match rate** can be
  reported to the supervisor without extra work (this is the M9 evaluation's raw data).

## 2. Scope

**In:** strip scan, typed entry with suggestions, prescription suggestions, confirmation card, batch
tray with preview checks,
medication list, findings panel, today's schedule, per-medicine reminder times (stored and shown),
migration `005`, API routes, `/patients/[id]/meds` page.

**Out (separate milestones):** push delivery and PWA (M7), voice entry (M6), doctor confirmation
(M8), the formal accuracy study (M9), a "course of treatment" entity, sourcing the interaction
rules (still 18 unverified rules; the UI must keep saying "informational only").

**Decision recorded:** interaction checks run across **all active medicines**, not per course.
Duplication across different prescribers is the actual harm (spec §1).

## 3. Decisions

| Decision | Choice | Reason |
|---|---|---|
| Primary input | Strip photo, then typed entry; prescriptions are suggestions | Handwriting OCR is unreliable; printed composition is checkable |
| Knowledge source | Only what is printed on the strip or stored in our DB. **No LLM knowledge lookups** | An AI guess of a salt must never reach an interaction verdict |
| Prescription rows | Insert as `pending`; count only after the user confirms | Old or misread prescriptions must not pollute checks |
| Resolution at upload | DB-only (exact, then trigram). No LLM in `process-document` | Groq free tier is already tight in that route |
| Reminders | Store times and show a Today timeline now; push delivery is M7 | Keeps this milestone bounded; Hobby plan allows daily crons only |
| Check scope | All active medicines | See §2 |
| Save rule | Nothing is saved without a confirmation card | Misreads are silent; a wrong salt gives a wrong verdict |

## 4. Entry paths

All three converge on one `ConfirmCard` and one write route.

### 4.1 Strip scan

`POST /api/patients/[id]/medications/scan` (multipart image, Bearer JWT). Saves nothing.

1. **Client resize.** The browser downsizes the photo to ≤1600px on the long edge as JPEG before
   upload (phone photos exceed Vercel's 4.5 MB body limit). Reuse `camera-modal` and `upload-box`.
2. **Read.** The vision model (`VISION_MODEL`, `reasoning_effort: 'none'`, as in `process-document`)
   returns JSON, every field nullable:
   `{ brand_name, strength_text, composition: [{ salt, strength, unit }], manufacturer, expiry }`.
   The prompt says: transcribe only what is printed; return null for anything not clearly visible;
   never complete a composition from your own knowledge.
3. **Verify** with the pure `verifyStrip(printed, dbMatch)` (§5).
4. Response: `{ printed, db_match, outcome, candidates }`. The client shows the confirmation card.

Groq errors reuse the user-facing messages from `process-document`'s `extractionError`, moved to a
shared `src/lib/groq-errors.js`.

### 4.2 Typed entry with suggestions

`GET /api/medicines/search?q=` backed by a SQL function `search_medicines(q text, lim int)` over
brands (92,970) and salts (1,350).

- Ranking: prefix matches first, then trigram similarity (typo tolerant: "combiflm" finds
  Combiflam). The browser debounces ~200 ms and requests at most 8 rows.
- **Brand rows** show their composition so the user can check: `Dolo 650 — paracetamol 650 mg · Micro Labs`.
  **Generic rows** are salts: `paracetamol (generic)`.
- Choosing a **brand** resolves directly from the DB (`resolution_source` = the brand's source,
  confidence = the brand's confidence).
- Choosing a **generic salt** asks for a strength, then stores a brand-less row carrying
  `custom_composition` (§6). Combinations: the user can add a second salt before confirming.
  `resolution_source = 'user_confirmed'`, confidence 1.0 (the salt identity is exact; the strength
  is the user's).
- Typed rows are written with `entry_source = 'manual'`; strip rows with `'strip'`.
- Text the user types but does not pick can be saved only as `unresolved`: visibly marked and
  excluded from checks.

### 4.3 Batch tray (several medicines per treatment)

A doctor usually prescribes 2–3 medicines at once, so adding is a batch, not a series of saves.

- Confirming a card moves it into a **tray** ("3 medicines ready") instead of writing it. The add bar
  stays open for the next one. The tray accepts any mix of strip scans and typed entries.
- **Save all** writes the tray in one `POST` (an array body). The write is all-or-nothing: if one
  row is rejected (bad frequency, duplicate open row), none are saved and the card that failed is
  highlighted. A row can be removed from the tray before saving.
- **Applies to all** (optional): start date, `duration_days` and prescribing doctor are entered once
  and copied to each tray row. Each row can override them. This is a data-entry shortcut only;
  there is no course entity, and checks still run across all active medicines (§2).
- **Preview before saving.** While the tray has rows, the findings panel previews the checks for
  *tray + the patient's existing active medicines* by calling the review-preview route (§8). Nothing
  is stored. Preview findings are labelled "not yet saved".
- The tray lives in client state. A page refresh clears it, so the UI warns before leaving with
  unsaved rows.
- Prescription suggestions (§4.4) are already batches: one prescription creates several `pending`
  rows, and the review queue offers **Confirm all** as well as per-row confirm.

### 4.4 Prescription suggestions

`process-document` is extended. The `medications` items gain nullable `frequency`, `duration_days`,
`food_relation`. After the document insert, each medicine is resolved DB-only through the existing
`resolveBrand` and inserted as `status = 'pending'`, `entry_source = 'ocr'`. A failure in this step
is logged and **never fails the upload**. Pending rows appear in a "Review these" queue; confirming
one opens the same confirmation card. They are excluded from all checks until confirmed.

## 5. Strip verification

`verifyStrip(printed, dbMatch) → { outcome, comparison }`. Pure; no I/O.

`dbMatch` comes from `resolveBrand(printed.brand_name + strength)`. Printed salt names pass through
the CDCI loader's `salt-names` canonicaliser (`acetaminophen`/`Paracetamol IP` → `paracetamol`;
counter-ions stripped) so both sides compare in the same vocabulary. Strengths compare after unit
normalisation; equal means equal within rounding, not "close".

| Outcome | Condition | Saved as | Counts in checks |
|---|---|---|---|
| `verified` | Brand resolved **and** salt set and strengths equal | the brand's own source; confidence = min(brand, 0.95) | yes |
| `database_only` | Brand resolved but nothing legible was printed to compare | the brand's own source; confidence = min(brand, 0.95) | yes |
| `mismatch` | Brand resolved but composition differs | user picks printed or database version; saved as `user_confirmed`. Both versions are kept in `verification` | yes, after the user's choice |
| `printed_only` | Brand not in DB, composition readable and salts all exist in `salts` | `resolution_source = 'strip_printed'`, confidence 0.7 | yes, flagged as unverified |
| `unreadable` | Nothing usable | not saved; prompt to retake or type | n/a |

A fuzzy candidate (`needs_confirmation`) is compared exactly like an exact match and the result is
marked `viaCandidate`; the user always confirms on the card.

Printed salts that do not exist in `salts` are not invented: the row is `printed_only` with those
salts shown to the user but **excluded from checks**, and the unverified-input finding names them.

## 6. Data (migration `005`)

```sql
-- patient_medications
alter table patient_medications drop constraint patient_medications_status_check;
alter table patient_medications add constraint patient_medications_status_check
  check (status in ('pending','active','completed','stopped'));
-- entry_source adds 'strip'; resolution_source adds 'strip_printed'
alter table patient_medications add column verification jsonb;          -- printed, db, outcome
alter table patient_medications add column custom_composition jsonb;    -- [{salt_id, strength_mg, unit}] for brand-less rows
alter table patient_medications add column strip_photo_path text;       -- optional, private bucket
alter table patient_medications add column reminder_times text[];       -- 'HH:MM'
alter table patient_medications add column reminders_enabled boolean not null default false;

-- one open row per patient and product: stops a re-upload counting one medicine twice
create unique index pm_one_open_row on patient_medications
  (patient_id, coalesce(brand_id::text, 'raw:' || lower(raw_name)))
  where status in ('pending','active');
```

Plus `match_brands(q, min_sim, lim)` and `search_medicines(q, lim)` SQL functions over the existing
`brands_trgm_idx` and `salts`. Migration `005` is applied by the user in the SQL editor, as for
`001`–`003`. `strip_photo_path` is added to the table but unused in this milestone: photos are
shown on the confirmation card from the browser and are not stored. Storing them needs a
multipart save route and is deferred.

**Active means** `status = 'active'` and (`end_date is null` or `end_date >= current_date`), computed
at read time; expiry is not written back. Different brands sharing a salt are still separate rows,
so the duplicate-salt finding still fires (the unique index only collapses the *same* product).

## 7. Engine adapter and review

`src/lib/meds/engine-input.js` (pure) maps a `patient_medications` row plus its salts to the engine's
shape (`id`, `resolutionSource`, `resolutionConfidence`, `salts[{saltId, strengthMg, …}]`,
`frequencyPerDay`, `unitsPerDay`). Brand rows take salts from `brand_salts`; brand-less rows from
`custom_composition`. This keeps the engine unchanged.

`GET /api/patients/[id]/review` loads active rows, salts and rules, then returns
`{ findings, schedule, notCounted }`, running `checkInteractions` and `buildSchedule` fresh on every
read. `notCounted` lists pending and unresolved rows so an incomplete check never looks clean.

## 8. API

All routes use a shared `src/lib/api-auth.js` (Bearer JWT verified through the anon client, then
queries made with the caller's JWT so RLS applies). Service role is used only for the strip photo
upload.

| Route | Purpose |
|---|---|
| `GET /api/medicines/search?q=` | Autocomplete |
| `POST /api/patients/[id]/medications/scan` | Read + verify a strip (no write) |
| `GET /api/patients/[id]/medications` | List (all statuses, with salts) |
| `POST /api/patients/[id]/medications` | Create one or many (array body, all-or-nothing) from confirmed cards, any entry source |
| `POST /api/patients/[id]/review/preview` | Findings and schedule for unsaved tray rows plus existing active medicines. Writes nothing |
| `PATCH /api/medications/[id]` | Confirm a pending row, stop, edit dose/frequency, set reminder times |
| `GET /api/patients/[id]/review` | Findings, schedule, not-counted list |

Validation at the boundary: frequency goes through `parseFrequency`; unknown or malformed values are
rejected with 400, not stored.

## 9. UI — `/patients/[id]/meds`

Existing design system (sky/teal, `rounded-2xl`, `easeOut` 200–350 ms, `cn()`, inline SVGs, four UX
states: loading, empty, error, populated). The page is separate from `dashboard/page.js` (699 lines).

- **Add bar:** search box with the suggestion dropdown (§4.2) and a "Scan strip" button.
- **ConfirmCard:** photo (strip path), read brand and salts, verification badge, inputs for dose,
  frequency, food relation, then "Add to tray".
- **Tray:** the cards added so far, an "Applies to all" row (start date, duration, doctor), remove
  per row, a "not yet saved" findings preview, and **Save all** (§4.3).
- **Active medicines:** each with its verification badge, the reminder toggle and times, and stop.
- **Review these:** pending prescription suggestions.
- **Findings:** duplicates first, then major, moderate, minor; red / amber / emerald; each shows
  provenance and confidence; wording is "discuss with your doctor".
- **Today:** timeline with the reason shown beside each shifted dose.
- A persistent disclaimer: informational only, not medical advice.
- A link to the page from `patient-card`.

## 10. Safety requirements

1. No salt reaches a check unless it was printed on the strip, stored in our DB, or chosen by the
   user from our salt list. No LLM-derived compositions.
2. A confirmation card precedes every save.
3. Findings keep their confidence, never rendered more certain than the least certain input.
4. Unresolved and unverified rows are visibly marked and listed in `notCounted` or flagged.
5. The system never tells a user to stop, start or change a medicine, and the scheduler never alters
   dose or frequency (existing invariants).
6. Persistent informational-only disclaimer. The 18 rules remain unsourced; the page must not claim
   clinical validity.

## 11. Testing

Vitest, pure and mocked-dependency tests in the style of the engine:

- `verifyStrip`: each outcome; vocabulary mapping; strength unit normalisation; a salt absent from
  `salts`; mismatch keeps both versions.
- `engine-input`: brand rows, brand-less rows, unresolved rows excluded.
- `search` ranking helper and dropdown mapping.
- `ingest` (prescription suggestions): resolves DB-only, never throws into the upload, `pending`.
- Route handlers with mocked Supabase: auth failure, bad frequency, duplicate open row.
- Batch create: array body saves all rows, or none when one is invalid (no partial write);
  "applies to all" defaults are copied and overridden per row.
- Preview route: tray rows are merged with existing active rows for the checks, nothing is written,
  and a tray row duplicating an existing open row is reported rather than double counted.
- A small set of real strip photos with ground truth for a measured match rate (supervisor result).
- SQL functions and the unique index verified against the scratch Postgres recipe before the user
  applies `005` to the live project.

## 12. Risks and open items

- **Vision accuracy on curved foil and glare** is unknown until measured; the confirmation card and
  the `unreadable` outcome are the mitigation. Keep the first photo set small and real.
- **Groq free-tier limits** affect the scan route; the friendly busy message applies.
- **CDCI licence says use within India;** hosting region check is still pending (tell the supervisor).
- **Interaction rules remain unsourced** (§2); separate workstream.
- **Reminder delivery** is not built here; the stored times are the contract for M7.
- Typed strengths for generic salts are user-entered and unchecked beyond numeric validation.

## 13. Build order

1. Migration `005`, SQL functions, scratch-DB verification.
2. Pure modules: `verifyStrip`, `engine-input`, search mapping (tests first).
3. `api-auth`, `groq-errors`, DB deps, search and review routes.
4. Scan route and medications routes (batch create, list, patch) and the review-preview route.
5. UI: add bar, ConfirmCard, batch tray, list, review panels, Today timeline.
6. `process-document` extension (prescription suggestions).
7. Strip photo set and match-rate script.
