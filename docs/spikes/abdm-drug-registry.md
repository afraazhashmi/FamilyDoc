# Spike: ABDM National Drug Registry

**Date:** 2026-10-06
**Timebox:** 4 hours (desk research only, about 30 minutes; no sandbox account was created)
**Question:** Can the ABDM Drug Registry replace a hand-curated brand→salt table?

## Findings

| Question | Answer | Evidence |
|---|---|---|
| Public HTTP API? | Announced as "open APIs", but no public endpoint documentation was found. A sandbox/testing portal exists. | [Digital Health News](https://www.digitalhealthnews.com/india-launches-national-drug-registry-under-abdm-bringing-standardized-medicine-information-nationwide); portal `https://drugregistrysbx.abdm.gov.in/dr/v3` returned only a "Drug Registry" title with no machine-readable content to an unauthenticated fetch |
| Credentials required? | Very likely yes. ABDM APIs generally need a sandbox client ID and secret issued after developer-portal approval. Not confirmed for the Drug Registry specifically. | [CoronaSafe ABDM sandbox guide](https://docs.coronasafe.network/abdm-documentation/implementers-guide/abdm-sandbox-integration-and-exit-process); `sandbox.abdm.gov.in` itself served no documentation |
| Brand → composition lookup? | Search by brand, generic, active ingredient and manufacturer is reported, plus strength and dosage form. Whether the API returns structured composition for a brand query is **unverified**. | [Medical Dialogues](https://medicaldialogues.in/news/industry/pharma/health-ministry-launches-drug-registry-to-standardise-medicine-data-174015) (about 123,000 brands, 10,000 generics, 29,000 substances; built by CDSCO and NRCeS) |
| Rate limit / terms? | **Unknown.** Nothing published that was reachable. The PIB press release returned HTTP 403 to automated fetch. | `pib.gov.in` PRID 2278991 (403) |
| Bulk download available? | **Unknown.** No bulk download is mentioned in any source found. | No source found |

## Decision

**GO** — registry becomes the primary resolution source; Task 5 seeds only ~40 brands
for offline test fixtures, and a follow-up task adds a registry client.

**NO-GO** — Task 5 proceeds with the full manual seed of ~300 brands.

**Chosen:** NO-GO

## Rationale

The registry is real and large, but nothing public confirms credential-free access, a brand→composition API response, or terms suitable for a student project. A hand-seeded table works offline, is testable and reproducible, and the resolver takes injected dependencies, so a registry client can be added later without rework. Revisit if ABDM sandbox credentials are obtained: a one-day follow-up should confirm the response shape and rate limits.
