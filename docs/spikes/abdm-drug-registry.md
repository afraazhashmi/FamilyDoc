# Spike: ABDM National Drug Registry

**Date:** 2026-10-06 (revised the same day: the first draft was desk research only)
**Question:** Can the ABDM Drug Registry replace a hand-curated brand→salt table?

## Findings

| Question | Answer | Evidence |
|---|---|---|
| Public HTTP API? | **No.** The website `https://drugregistrysbx.abdm.gov.in/dr/v3` has a public search box, but the JSON API behind it (`/drug-registry/v1/search`, `/drug-registry/v1/brand/{id}`) answers a plain HTTP client with `401 Missing Credentials`. Only the site's own front end can call it. | `curl` on 2026-10-06 |
| Credentials required? | **Yes** for the API: an `Authorization: Bearer` token or an `apikey` header, per the 401 body. Issued through the ABDM sandbox. Not obtained. | 401 response body |
| Brand → composition lookup? | **Yes, through the website.** Searching "Combiflam" returns "Acetaminophen 325 mg and ibuprofen 400 mg", matching our seed. Livogen is absent. | Manual search on 2026-10-06 |
| Rate limit / terms? | **Unknown.** Not published on the site. | No source found |
| Bulk download available? | **Not from the registry site.** The same national data (CDCI, built by NRCeS at C-DAC Pune) is downloadable as the CDCI Flat Files Package and the Drug Information Service Bundle, under CC BY 4.0. | `https://www.nrces.in/services/national-releases` |

## Decision

**NO-GO** on the live registry API: no credentials, so no automated or reproducible use.

**GO** on CDCI as the brand catalogue source. See section 17 of the design spec and
`docs/superpowers/plans/2026-10-06-cdci-brand-loader.md`.

## Rationale

The registry is real and large, and its data is reachable by hand, but the API needs
credentials issued through the ABDM sandbox. The CDCI flat files carry the same national
drug identifiers without that dependency, are licensed for reuse within India, and give a
complete multi-ingredient composition for each of about 93,000 brands. Revisit the live API
if sandbox credentials are obtained; it would then be a freshness check, not a prerequisite.
