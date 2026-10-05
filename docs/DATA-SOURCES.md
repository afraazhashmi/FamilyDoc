# Data sources

## Common Drug Codes for India (CDCI), Flat Files Package

Used to populate the brand and ingredient tables (`db/seed/004_cdci_load.sql`).

> Contains data from the Common Drug Codes for India (CDCI), © Centre for Development of
> Advanced Computing (C-DAC), Pune, produced by the National Resource Centre for EHR Standards
> (NRCeS), licensed under the Creative Commons Attribution 4.0 International Public License
> (https://creativecommons.org/licenses/by/4.0/). Contains SNOMED CT codes and terms from its
> International Release, governed by the SNOMED CT Affiliate License extended within India;
> SNOMED CT® is a registered trademark of SNOMED International. Brand names and trade names
> are copyright of their respective owners.

- Source: https://www.nrces.in/services/national-releases (release downloaded 2026-10-06,
  files dated 31 August 2026).
- Terms: use within India. C-DAC does not warrant the accuracy, completeness or currency of
  the content. Changes made: brand and generic records were parsed into brand, ingredient and
  strength rows, ingredient names were mapped to a common vocabulary, and records that could
  not be parsed completely were omitted.

## Hand-written data

- `db/seed/001_salts.sql`, `002_interaction_rules.sql`, `003_brands.sql` were written by the
  project author from general pharmacology knowledge. The `source_ref` labels on the
  interaction rules have **not** been verified against the lists they name. Treat the rules as
  illustrative until each is checked against a cited source.

## Evaluated and not used

- Kaggle "Extensive A-Z Medicines Dataset of India": at most two ingredients per product and
  conflicting duplicate names (see spec section 17).
- ABDM National Drug Registry API: requires credentials (see `docs/spikes/abdm-drug-registry.md`).
- DrugSetu API: terms forbid bulk extraction and database replication and exclude use for
  treatment decisions.
