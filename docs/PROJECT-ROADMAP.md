# FamilyDoc — Medication Intelligence Engine
## Project Roadmap (7th & 8th Semester, B.Tech CSE)

A one-page-per-section guide to what is being built, why, how, and in what order.
Companion to the technical spec at `docs/superpowers/specs/2026-08-10-medication-intelligence-design.md`.

---

## 1. Problem Statement

Indian patients routinely consult multiple doctors who cannot see each other's prescriptions.
A GP prescribes **Dolo 650**; a dentist prescribes **Combiflam** a week later. Neither knows about
the other, and neither does the patient.

Both contain **paracetamol**. The patient is now taking it from two sources under two different
brand names, with no indication that the doses stack.

This is worse in India than in most countries because **Fixed-Dose Combinations (FDCs)** — single
pills containing two or more active ingredients — are far more prevalent here. A brand name reveals
nothing about its composition, so duplication is invisible without a lookup.

**The gap:** existing Indian health apps digitise *documents*. None reconcile the resulting
*medication list* and reason over it.

---

## 2. Existing Systems Reviewed

| System | Country | What it does | Why it doesn't solve this |
|---|---|---|---|
| **Denmark FMK** | DK | National shared medication record since 2009; 500M+ prescriptions, ~40 integrated systems | National infrastructure; no Indian equivalent |
| **Surescripts** | US | E-prescribing network linking EHRs to pharmacies | Routing layer, not a patient-facing reconciler |
| **NHS EPS** | UK | Electronic prescription transmission GP → pharmacy | Transmission only, no interaction reasoning |
| **ABDM / ABHA** | IN | 848M health IDs, record linkage, UHI | Infrastructure for *storage and exchange*, not analysis |
| **Practo Ray, Eka Care, HealthPlix** | IN | Clinic EMR + e-prescribing for doctors | Doctor-side tools; the *family* never sees a combined view |

**Key finding:** the international state of the art (Denmark, Nordics) is the **shared medication
record** — one reconciled list per patient that many systems write into. The prescribing interface
is a commodity; the reconciled list is the valuable asset. This project builds that layer for the
Indian context.

**Constraint discovered during research:** the NLM RxNav Drug Interaction API — the standard free
source for such checks and the one most tutorials assume — **was discontinued on 2 January 2024**.
Additionally, RxNorm (the US drug vocabulary) does not contain Indian brand names. Both facts force
an India-specific data strategy rather than an off-the-shelf integration, and are a substantive part
of this project's contribution.

---

## 3. Objectives

1. Map Indian trade names to their **active salts** despite OCR noise and naming variation.
2. Detect **duplicate salts** and **known interactions** across a patient's currently active medicines.
3. Generate a **daily schedule** honouring prescribed frequency, food instructions, and required time gaps.
4. Accept medication input by **OCR, typing, and voice**, tracking the reliability of each.
5. Deliver as an **installable PWA** with a morning schedule digest.

---

## 4. Novelty / Contribution

What makes this defensible as a final-year project rather than a CRUD app:

- **FDC-aware duplicate detection.** Decomposing brands into salts and summing exposure across
  products is not something existing Indian consumer apps do.
- **Provenance-aware confidence.** Every medication carries how reliably it was identified
  (OCR / voice / fuzzy match / AI guess / human-confirmed), and **a warning is never shown as more
  certain than the data behind it.** This is the core safety property of the system.
- **Self-improving reference data.** Every AI-resolved or human-confirmed brand is cached, so
  coverage grows with use rather than staying fixed at the seed set.
- **Working around dead infrastructure.** Building a functioning interaction checker *after* the
  standard free API was withdrawn is itself the engineering problem.

---

## 5. Technology Stack

| Layer | Technology | Why this one |
|---|---|---|
| Frontend + Backend | **Next.js 14** (App Router) | Already the project's stack; API routes remove the need for a separate service |
| Database | **Supabase (PostgreSQL)** | Already in use; RLS gives per-user isolation without hand-written auth checks |
| Fuzzy matching | **`pg_trgm`** (Postgres extension) | Trigram similarity in the database — no `rapidfuzz`-style external library needed |
| AI extraction | **Groq** — `llama-4-scout` (vision), `llama-3.3-70b` (text) | Already integrated; free tier; vision model reads handwriting |
| Speech-to-text | **Groq `whisper-large-v3-turbo`** | Handles Indian-English accents and Hindi/English mixing; accepts a vocabulary prompt to bias toward drug names |
| Semantic search | **pgvector** + local MiniLM embeddings | Already built in an earlier phase |
| Styling | **Tailwind CSS v4** + Framer Motion | Existing design system |
| Testing | **Vitest** | JS-native equivalent of pytest; the medical logic modules demand automated tests |
| Delivery | **PWA** (manifest + service worker + Web Push) | ~95% of the Indian market is Android, where web push works fully |

**A deliberate architectural decision worth explaining:** the system is split by *cost and
volatility*.

| Stage | Cost | Changes over time? | Strategy |
|---|---|---|---|
| Brand → salt | Expensive (may call an AI model) | **No** — Dolo 650 is always paracetamol | Resolve once, cache permanently |
| Interactions + schedule | Cheap (pure computation) | **Yes** — changes as courses start and end | Recompute on every page load |

This means no AI calls happen when viewing the page, results are never stale, and the medical
logic is written as **pure functions** — no database, no network — which is what makes it
automatically testable.

---

## 6. Phase Plan

### Semester 7 — Core Engine and Web Application

| # | Milestone | Work | Output |
|---|---|---|---|
| **M0** | Foundation | ABDM Drug Registry feasibility spike; Vitest setup; database schema + migrations; seed salts, brands, interaction rules | Schema live, tests runnable |
| **M1** | Resolution engine | `normalize`, `frequency`, `salt-resolver` modules: exact → trigram → AI fallback → unresolved | Brand names resolve to salts |
| **M2** | Interaction engine | `interactions` module: duplicate-salt detection with dose summing, pairwise rule lookup, confidence propagation | Warnings generated correctly |
| **M3** | Scheduler | `scheduler` module: frequency expansion, meal anchoring, separation shifting, conflict detection | Daily schedule generated |
| **M4** | API + integration | REST routes; extend prescription OCR to capture frequency, duration and food instructions | End-to-end from upload to warnings |
| **M5** | User interface | `/patients/[id]/meds` — active medicines, confirmation queue, findings panel, schedule timeline | **Demonstrable working system** |

> **Semester 7 deliverable:** a working web application where uploading two overlapping
> prescriptions produces a duplicate-salt warning and a time-gapped daily schedule.

### Semester 8 — Input Channels, Delivery, and Evaluation

| # | Milestone | Work | Output |
|---|---|---|---|
| **M6** | Voice entry | Browser audio capture → Whisper transcription → existing resolver → mandatory confirmation step | Speak a medicine name to add it |
| **M7** | PWA + digest | Manifest, service worker, offline medication list, Web Push, daily 07:00 digest via scheduled job | Installable app with reminders |
| **M8** | Doctor-in-the-loop | Short-lived confirmation link/QR: doctor taps once to verify or correct an OCR-extracted list — no signup, no EMR | Highest-reliability data source |
| **M9** | Evaluation | Accuracy measurement against a labelled test set; results written up (see §7) | **Quantitative results for the thesis** |

> **Semester 8 deliverable:** multi-channel input with human verification, installable on a phone,
> plus measured accuracy figures.

**Why this order.** The engine comes first because it is the contribution; every later milestone
improves the *quality of its input* without changing the engine itself. Each input channel writes
to the same medication table with a different reliability label, so M6 and M8 are additions, not
rewrites. This is the design's central property and the thing most worth explaining in a viva.

---

## 7. Evaluation Methodology

A functioning demo is not a result. Four measurable criteria:

| Criterion | Method | Target |
|---|---|---|
| **Salt resolution accuracy** | 100 real Indian brand names (incl. OCR-noisy variants) against known compositions; measure top-1 accuracy | ≥ 90% on seeded brands |
| **Duplicate detection** | Constructed regimens with known overlaps and known non-overlaps; measure precision and recall | Recall ≥ 95%, zero false positives on distinct salts |
| **Schedule validity** | Assert invariants across generated schedules: dose never altered, frequency preserved, separation satisfied or conflict raised | 100% — these are invariants, not targets |
| **Voice transcription** | Spoken brand names across accents; measure resolution accuracy after transcription | Compared against typed baseline |

Automated unit tests on the four pure modules provide continuous regression checking throughout.

---

## 8. Safety Design

The system gives information about medicines, so these constraints are architectural, not cosmetic:

1. A persistent disclaimer: **informational only, not medical advice**.
2. Findings always say *"discuss with your doctor"* — the system **never** tells a user to start,
   stop, or change a medication.
3. The scheduler changes **when** a dose is taken, never **what** or **how much**.
4. Medicines that could not be identified are **excluded from checking and visibly marked**, so an
   incomplete check never appears clean.
5. Every warning displays how reliably its underlying data was identified.
6. Voice input always requires visual confirmation before saving.

---

## 9. Risks and Mitigation

| Risk | Impact | Mitigation |
|---|---|---|
| No complete free Indian drug database exists | Cannot resolve all brands | Seed the ~300 most-prescribed brands; AI fallback for the long tail; cache every resolution so coverage compounds |
| AI may return a wrong composition | Wrong warning shown | Mark AI-derived data as unverified; propagate lower confidence into every finding derived from it |
| Handwritten prescription OCR is unreliable | Bad input data | Multiple input channels (voice, typing, doctor confirmation), each labelled by reliability |
| ABDM Drug Registry API may not be publicly usable | Fallback to manual seeding | Tested as an M0 spike *before* committing to a data strategy |
| Vercel free tier allows only daily scheduled jobs | No per-dose reminders | Ship a daily digest, which fits the limit; per-dose reminders deferred |

---

## 10. Future Scope

- **ABDM integration** — import signed e-prescriptions directly, the highest-reliability source.
- **Pharmacy bill scanning** — printed receipts OCR far more accurately than handwriting.
- **SaaS for clinics** — the doctor confirmation flow (M8) is the wedge: it asks a doctor for one
  tap rather than an EMR migration, which is a far lower adoption barrier than competing with
  Practo or Eka Care head-on.
- **Regional language support** — Whisper already handles Hindi; the UI does not yet.

---

## 11. One-Paragraph Summary

*FamilyDoc is a family health record application that reconciles prescriptions from multiple doctors
into a single medication list per patient. It decomposes Indian brand names into their active
pharmaceutical ingredients, detects when two brands deliver the same salt — a common and invisible
risk given India's prevalence of fixed-dose combinations — checks for known drug interactions, and
generates a daily schedule that respects prescribed frequency, food instructions and required time
gaps between medicines. Medications can be added by photographing a prescription, typing, or
speaking, and every entry carries a reliability label that propagates into any warning derived from
it, so the system never presents a conclusion as more certain than the data supporting it.*
