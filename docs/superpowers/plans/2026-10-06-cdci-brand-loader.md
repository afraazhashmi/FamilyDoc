# CDCI Brand Catalogue Loader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load India's official brand catalogue (about 93,000 brands with complete multi-ingredient compositions) into the `brands`, `salts` and `brand_salts` tables, so the resolver can answer most real prescriptions from a government-curated source instead of 40 hand-seeded brands.

**Architecture:** Four small pure parsers (TSV, generic-name grammar, salt-name mapping, brand match key) feed one pure assembler, `buildLoadSet`, which returns the rows to load plus a report of everything it skipped. A thin Node script writes those rows as CSV; a psql SQL file loads the CSVs through staging tables with `on conflict do nothing`, so re-runs are safe and hand-verified seed brands always win.

**Tech Stack:** Vitest, Node ESM run through `vite-node` (the repo's modules use extensionless imports, which plain Node cannot resolve), PostgreSQL 17 `\copy`, Docker for a throwaway verification database.

**Spec:** `docs/superpowers/specs/2026-08-10-medication-intelligence-design.md` (section 17, added by Task 8, records this decision). **Prerequisite:** the M0–M3 plan, `docs/superpowers/plans/2026-08-10-medication-engine-core.md`, is implemented (the `worktree-medication-engine-core` branch, suite 84/84).

## Global Constraints

- **Purity:** every file in `src/lib/meds/cdci/` MUST NOT import Supabase, Groq, `fetch`, or `node:*` modules, and must not read the clock. Only `scripts/build-cdci-load.mjs` touches the file system.
- **Never load a half-understood medicine:** a brand whose generic is missing or does not parse completely is skipped and counted in the report. A brand with missing salts must never reach the database (the engine silently drops such medicines from every check).
- **Strength policy:** only plain mass units (`mg`, `g`, `mcg`, `microgram`, `ng`, `nanogram`, `milligram`) become `strength_mg`. Concentrations (`mg/5ml`), international units, percentages and anything else load with `strength_mg` null and the raw unit kept. A wrong number is worse than an unknown one.
- **Seed wins:** a CDCI brand whose `normalized_name` already exists (the 40 hand-verified seed brands) is not inserted, and neither is its composition.
- **Match-key agreement:** `brandKey` MUST build its key through `normalizeBrandName` from `src/lib/meds/normalize.js`, the same function the resolver applies to user input.
- **Resolution source vocabulary (changed by this plan):** exactly `'seed' | 'cdci' | 'llm' | 'user_confirmed' | 'unresolved'`. The earlier vocabulary lacked `'cdci'`.
- **CDCI confidence:** `0.95` for every loaded brand, stored in `brands.confidence`. Below the hand-verified seed's `1.0`, above the LLM cap of `0.5`.
- **Licence:** the CDCI content is CC BY 4.0 for use within India. The attribution text in `docs/DATA-SOURCES.md` (Task 8) MUST ship with any deployed copy of the data.
- **Module format:** ES modules in `src/`, Conventional Commits, `next.config.js` untouched (same as the M0–M3 plan).

## Review Focus

Input classes the spec implies but a casual test suite would miss, most likely first. Each has a pinned test in the task that owns the code.

1. **A combination product with three or more ingredients** must keep all of them (the Kaggle file silently kept two). Pinned by Task 2 (four-ingredient parse) and Task 6 (combination brand).
2. **A brand whose generic is absent or unparseable** must not be loaded with zero or partial salts. Pinned by Task 6 (`noGeneric`, `unparseableGeneric`).
3. **A liquid, cream or IU strength** (`200 mg/5 mL`, `1000 IU`) must never become a per-dose mg number. Pinned by Task 2 (`strengthToMg` returns null) and Task 6 (`mg/5ml` stays null).
4. **Two products sharing one key** (an injection and a tablet both called "Azithral 500") must not collide, and a CDCI row must never overwrite a seed brand. Pinned by Task 6 (uniqueness) and Task 7 (seed rows untouched, in the real database).
5. **Running the load twice** must change nothing. Pinned by Task 7 (second run inserts 0 rows).

Known limits, deliberately not fixed here and recorded in the spec by Task 8: a prescription that omits the strength ("Tab Crocin") matches several strengths by trigram and comes back as `needs_confirmation`, never as a silent pick; a typo such as "Dolo 65O" scores about 0.64 on real `pg_trgm`, below the 0.85 auto-accept threshold; CDCI carries no interaction severity data.

## File Structure

| File | Responsibility |
|---|---|
| `src/lib/meds/cdci/tsv.js` (+ test) | Parse a CDCI flat file into row objects |
| `src/lib/meds/cdci/parse-generic.js` (+ test) | Generic name → ingredients with amounts and units; unit → mg conversion |
| `src/lib/meds/cdci/salt-names.js` (+ test) | Base ingredient name → canonical salt name |
| `src/lib/meds/cdci/brand-key.js` (+ test) | Brand name → `{ key, form }` match key |
| `src/lib/meds/cdci/csv.js` (+ test) | Rows → CSV text for `\copy` |
| `src/lib/meds/cdci/build-load-set.js` (+ test) | Assemble salts, brands, compositions and the skip report |
| `src/lib/meds/cdci-contract.test.js` | Pin two engine behaviours the loaded data relies on |
| `scripts/build-cdci-load.mjs` | Read the flat files, write the CSVs and report |
| `db/migrations/002_cdci_support.sql` | `cdci_id`, `dose_form`, widened source vocabularies |
| `db/seed/004_cdci_load.sql` | psql loader through staging tables |
| `db/dev/scratch_stubs.sql`, `db/dev/verify_cdci_load.sql` | Local verification only |
| `docs/DATA-SOURCES.md`, spec section 17, spike correction | Attribution, decision record |

---

### Task 1: TSV reader

**Files:**
- Create: `src/lib/meds/cdci/tsv.js`
- Test: `src/lib/meds/cdci/tsv.test.js`

**Interfaces:**
- Consumes: nothing
- Produces: `parseTsv(text: string) → Array<Record<string, string>>`, keyed by the header row, values trimmed, never throws

- [ ] **Step 1: Write the failing test**

Create `src/lib/meds/cdci/tsv.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { parseTsv } from './tsv'

describe('parseTsv', () => {
  it('maps each row onto the header names', () => {
    const rows = parseTsv('Identifier\tBrand Name\n1\tDolo 650 mg oral tablet\n2\tCombiflam\n')
    expect(rows).toEqual([
      { Identifier: '1', 'Brand Name': 'Dolo 650 mg oral tablet' },
      { Identifier: '2', 'Brand Name': 'Combiflam' },
    ])
  })

  it('handles CRLF line endings and a byte-order mark', () => {
    const rows = parseTsv('﻿Identifier\tName\r\n7\tCarbimazole\r\n')
    expect(rows).toEqual([{ Identifier: '7', Name: 'Carbimazole' }])
  })

  it('tolerates a trailing tab and rows shorter than the header', () => {
    const rows = parseTsv('A\tB\tC\n1\tx\t\t\n2\n')
    expect(rows).toEqual([
      { A: '1', B: 'x', C: '' },
      { A: '2', B: '', C: '' },
    ])
  })

  it('ignores blank lines and returns an empty list for empty input', () => {
    expect(parseTsv('A\tB\n\n1\t2\n\n')).toEqual([{ A: '1', B: '2' }])
    expect(parseTsv('')).toEqual([])
    expect(parseTsv(null)).toEqual([])
  })

  it('does not treat quotes specially', () => {
    expect(parseTsv('A\n"quoted"\n')).toEqual([{ A: '"quoted"' }])
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- cdci/tsv`
Expected: FAIL — `Failed to load url ./tsv`

- [ ] **Step 3: Implement**

Create `src/lib/meds/cdci/tsv.js`:

```js
/**
 * Parses a CDCI flat-file (tab-separated, header row, no quoting) into row
 * objects keyed by header name. Handles a BOM, CRLF line endings, blank lines
 * and rows with fewer cells than the header.
 */
export function parseTsv(text) {
  const lines = String(text ?? '')
    .replace(/^﻿/, '')
    .split('\n')
    .map(line => line.replace(/\r$/, ''))
    .filter(line => line.length > 0)

  if (lines.length === 0) return []

  const header = lines[0].split('\t')

  return lines.slice(1).map(line => {
    const cells = line.split('\t')
    const row = {}
    header.forEach((name, i) => {
      row[name] = (cells[i] ?? '').trim()
    })
    return row
  })
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- cdci/tsv`
Expected: PASS, 5 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/cdci/tsv.js src/lib/meds/cdci/tsv.test.js
git commit -m "feat: CDCI flat-file TSV reader"
```

---

### Task 2: Generic-name parser

**Files:**
- Create: `src/lib/meds/cdci/parse-generic.js`
- Test: `src/lib/meds/cdci/parse-generic.test.js`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `parseGenericName(name) → Array<{ name: string, amount: number, unit: string }> | null` — `name` is the lower-cased base ingredient, `unit` is lower-cased with spaces removed (`'mg/5ml'`). Returns `null` when any part of the name does not fit the grammar.
  - `strengthToMg(amount: number, unit: string) → number | null`
  - `UNIT_PATTERN: string` — regex source for a unit with an optional `/per` part, reused by Task 4.

Background: CDCI generic names read `<Base> [(as <salt>)] <amount> <unit>`, joined by ` and `, then the dose form. The base name is the parent moiety and the strength is expressed as that base. In the June 2026 release this grammar parses 10,252 of 10,305 generics (99.5%) and the ingredient count matched the substance-id count in every parsed row.

- [ ] **Step 1: Write the failing test**

Create `src/lib/meds/cdci/parse-generic.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { parseGenericName, strengthToMg } from './parse-generic'

describe('parseGenericName', () => {
  it('parses a single ingredient', () => {
    expect(parseGenericName('Acetaminophen 650 mg oral tablet')).toEqual([
      { name: 'acetaminophen', amount: 650, unit: 'mg' },
    ])
  })

  it('uses the base name and ignores the "(as salt)" qualifier', () => {
    expect(
      parseGenericName('Pantoprazole (as pantoprazole sodium) 20 mg gastro-resistant oral tablet')
    ).toEqual([{ name: 'pantoprazole', amount: 20, unit: 'mg' }])
  })

  it('parses two ingredients', () => {
    expect(parseGenericName('Acetaminophen 325 mg and ibuprofen 400 mg oral tablet')).toEqual([
      { name: 'acetaminophen', amount: 325, unit: 'mg' },
      { name: 'ibuprofen', amount: 400, unit: 'mg' },
    ])
  })

  it('keeps all four ingredients of a combination the Kaggle file truncated', () => {
    const r = parseGenericName(
      'Aspirin 325 mg and butalbital 50 mg and caffeine 40 mg and codeine phosphate 30 mg oral capsule'
    )
    expect(r.map(i => i.name)).toEqual(['aspirin', 'butalbital', 'caffeine', 'codeine phosphate'])
  })

  it('does not split on the " and " inside a release-type phrase', () => {
    const r = parseGenericName(
      'Glimepiride 3 mg and Metformin hydrochloride 500 mg and Voglibose 300 mcg conventional release and prolonged-release oral tablet'
    )
    expect(r.map(i => i.name)).toEqual(['glimepiride', 'metformin hydrochloride', 'voglibose'])
    expect(r[2]).toEqual({ name: 'voglibose', amount: 300, unit: 'mcg' })
  })

  it('keeps concentration units intact', () => {
    const r = parseGenericName(
      'Amoxicillin 200 mg/5 mL and clavulanate potassium (as Clavulanic acid) 28.5 mg/5 mL powder for oral suspension'
    )
    expect(r).toEqual([
      { name: 'amoxicillin', amount: 200, unit: 'mg/5ml' },
      { name: 'clavulanate potassium', amount: 28.5, unit: 'mg/5ml' },
    ])
  })

  it('handles digits inside an ingredient name and thousands separators', () => {
    expect(parseGenericName('Vitamin B12 500 microgram oral tablet')).toEqual([
      { name: 'vitamin b12', amount: 500, unit: 'microgram' },
    ])
    expect(parseGenericName('Dextrose 1,000 mg oral tablet')[0].amount).toBe(1000)
  })

  it('parses international units', () => {
    expect(parseGenericName('Cholecalciferol 1000 IU and Folic acid 1.5 mg oral tablet')).toEqual([
      { name: 'cholecalciferol', amount: 1000, unit: 'iu' },
      { name: 'folic acid', amount: 1.5, unit: 'mg' },
    ])
  })

  it('returns null rather than guessing when the grammar does not match', () => {
    expect(parseGenericName('Oral rehydration salts')).toBeNull()
    expect(parseGenericName('Paracetamol 500 mg and something without a strength')).toBeNull()
    expect(parseGenericName('')).toBeNull()
    expect(parseGenericName(null)).toBeNull()
    expect(parseGenericName(undefined)).toBeNull()
  })
})

describe('strengthToMg', () => {
  it('passes milligrams through and converts other plain mass units', () => {
    expect(strengthToMg(650, 'mg')).toBe(650)
    expect(strengthToMg(50, 'microgram')).toBe(0.05)
    expect(strengthToMg(300, 'mcg')).toBe(0.3)
    expect(strengthToMg(1, 'g')).toBe(1000)
    expect(strengthToMg(250, 'ng')).toBe(0.00025)
  })

  it('returns null for concentrations, units and percentages', () => {
    expect(strengthToMg(200, 'mg/5ml')).toBeNull()
    expect(strengthToMg(1000, 'iu')).toBeNull()
    expect(strengthToMg(500000, 'unit')).toBeNull()
    expect(strengthToMg(2, '%')).toBeNull()
  })

  it('returns null for a non-numeric amount', () => {
    expect(strengthToMg(NaN, 'mg')).toBeNull()
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- cdci/parse-generic`
Expected: FAIL — `Failed to load url ./parse-generic`

- [ ] **Step 3: Implement**

Create `src/lib/meds/cdci/parse-generic.js`:

```js
/**
 * Parses a CDCI generic name into ingredients with strengths.
 *
 * CDCI names follow one grammar: "<Base> [(as <salt>)] <amount> <unit>", joined
 * by " and ", followed by the dose form, e.g.
 *   "Acetaminophen 325 mg and ibuprofen 400 mg oral tablet"
 *   "Pantoprazole (as pantoprazole sodium) 20 mg gastro-resistant oral tablet"
 * The base name is the parent moiety, and the strength is expressed as that base.
 */

// Dose-form phrases that contain " and " and would otherwise split an ingredient.
const PRE_CLEAN = [
  /conventional release and prolonged-release/gi,
  /gastro-resistant and prolonged-release/gi,
  /\bear and eye\b/gi,
]

const UNIT =
  '(?:million\\s+)?' +
  '(?:microgram|milligram|nanogram|mg|g|mcg|ng|unit|iu|miu|mmol|meq|microliter|mbq|mci|ml|%)' +
  '(?:\\s*/\\s*(?:\\d[\\d.,]*\\s*)?(?:ml|mg|g|actuation|vial|dose|l|unit|cm2|hour|h|patch|sachet|tablet|capsule|kg))?'

/** Regex source for "<unit>[/<per>]"; shared with brand-name parsing. */
export const UNIT_PATTERN = UNIT

const PART = new RegExp(
  `^(.+?)(?:\\s+\\(as\\s+[^)]*\\))?\\s+(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNIT})(?=\\s|$)`,
  'i'
)

/**
 * @returns {Array<{name: string, amount: number, unit: string}> | null}
 *   null when the name does not follow the grammar, so callers can skip and
 *   report the row instead of loading a half-understood composition.
 */
export function parseGenericName(name) {
  if (typeof name !== 'string' || !name.trim()) return null

  let text = name
  for (const re of PRE_CLEAN) text = text.replace(re, ' ')

  const ingredients = []
  for (const part of text.split(/\s+and\s+/i)) {
    const m = PART.exec(part.trim())
    if (!m) return null
    ingredients.push({
      name: m[1].trim().toLowerCase(),
      amount: Number(m[2].replace(/,/g, '')),
      unit: m[3].toLowerCase().replace(/\s+/g, ''),
    })
  }
  return ingredients
}

const TO_MG = {
  mg: v => v,
  milligram: v => v,
  g: v => v * 1000,
  mcg: v => v / 1000,
  microgram: v => v / 1000,
  ng: v => v / 1e6,
  nanogram: v => v / 1e6,
}

/**
 * Converts a plain per-unit mass strength to milligrams. Concentrations
 * ("mg/5ml"), international units, percentages etc. return null: they cannot be
 * turned into a per-dose mg figure without knowing the volume or dose, and a
 * wrong number is worse than an unknown one.
 */
export function strengthToMg(amount, unit) {
  const convert = TO_MG[unit]
  if (!convert || !Number.isFinite(amount)) return null
  return Number(convert(amount).toFixed(9))
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- cdci/parse-generic`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/cdci/parse-generic.js src/lib/meds/cdci/parse-generic.test.js
git commit -m "feat: CDCI generic-name parser with unit conversion"
```

---

### Task 3: Salt-name mapping

**Files:**
- Create: `src/lib/meds/cdci/salt-names.js`
- Test: `src/lib/meds/cdci/salt-names.test.js`

**Interfaces:**
- Consumes: nothing
- Produces: `canonicalSaltName(rawBase: string) → string` — lower-case, counter-ion words stripped, aliased onto the seed vocabulary (`acetaminophen → paracetamol`, `clavulanate → clavulanic acid`, `cholecalciferol → vitamin d3`, `ferrous sulfate → ferrous sulphate`)

The 39 hand-curated salts carry the daily ceilings and are the only ones the 18 interaction rules mention, so CDCI names must land on exactly those names or the loaded brands would never meet a rule. In the June 2026 release the other 1,326 distinct names load as new salts with no ceiling.

- [ ] **Step 1: Write the failing test**

Create `src/lib/meds/cdci/salt-names.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { canonicalSaltName } from './salt-names'

describe('canonicalSaltName', () => {
  it('maps CDCI names onto the names the interaction rules use', () => {
    expect(canonicalSaltName('acetaminophen')).toBe('paracetamol')
    expect(canonicalSaltName('cholecalciferol')).toBe('vitamin d3')
    expect(canonicalSaltName('ferrous sulfate')).toBe('ferrous sulphate')
  })

  it('strips counter-ion words', () => {
    expect(canonicalSaltName('pantoprazole sodium')).toBe('pantoprazole')
    expect(canonicalSaltName('metformin hydrochloride')).toBe('metformin')
    expect(canonicalSaltName('diclofenac sodium')).toBe('diclofenac')
    expect(canonicalSaltName('metoprolol tartrate')).toBe('metoprolol')
    expect(canonicalSaltName('levocetirizine dihydrochloride')).toBe('levocetirizine')
  })

  it('strips several trailing words', () => {
    expect(canonicalSaltName('levothyroxine sodium anhydrous')).toBe('levothyroxine')
  })

  it('applies an alias after stripping', () => {
    expect(canonicalSaltName('clavulanate potassium')).toBe('clavulanic acid')
  })

  it('leaves names that merely contain a salt-like word', () => {
    expect(canonicalSaltName('calcium carbonate')).toBe('calcium carbonate')
    expect(canonicalSaltName('potassium chloride')).toBe('potassium chloride')
    expect(canonicalSaltName('sodium bicarbonate')).toBe('sodium bicarbonate')
  })

  it('never strips a name down to nothing', () => {
    expect(canonicalSaltName('sodium')).toBe('sodium')
  })

  it('keeps distinct drugs distinct', () => {
    expect(canonicalSaltName('esomeprazole')).toBe('esomeprazole')
    expect(canonicalSaltName('levocetirizine')).toBe('levocetirizine')
    expect(canonicalSaltName('cetirizine hydrochloride')).toBe('cetirizine')
  })

  it('normalises case and whitespace', () => {
    expect(canonicalSaltName('  Pantoprazole   SODIUM ')).toBe('pantoprazole')
    expect(canonicalSaltName(undefined)).toBe('')
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- cdci/salt-names`
Expected: FAIL — `Failed to load url ./salt-names`

- [ ] **Step 3: Implement**

Create `src/lib/meds/cdci/salt-names.js`:

```js
/**
 * Maps a CDCI base ingredient name onto the canonical salt name used by the
 * interaction rules, so "Acetaminophen" and "Pantoprazole sodium" meet rules
 * written against "paracetamol" and "pantoprazole".
 */

// Counter-ion and hydration words that are not part of the parent moiety.
// 'sulfate', 'chloride', 'citrate' etc. are deliberately absent: stripping them
// would turn "ferrous sulfate" into "ferrous".
const STRIP = new Set([
  'hydrochloride', 'dihydrochloride', 'hydrobromide', 'sodium', 'potassium',
  'besylate', 'besilate', 'maleate', 'fumarate', 'tartrate', 'succinate',
  'bisulfate', 'bisulphate', 'mesylate',
  'anhydrous', 'dihydrate', 'monohydrate', 'trihydrate', 'hydrate',
])

// CDCI uses INN/USAN names; the seed data and rules use the common Indian name.
const ALIASES = new Map([
  ['acetaminophen', 'paracetamol'],
  ['clavulanate', 'clavulanic acid'],
  ['cholecalciferol', 'vitamin d3'],
  ['ferrous sulfate', 'ferrous sulphate'],
])

export function canonicalSaltName(rawBase) {
  const words = String(rawBase ?? '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
  while (words.length > 1 && STRIP.has(words[words.length - 1])) words.pop()
  const name = words.join(' ')
  return ALIASES.get(name) ?? name
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- cdci/salt-names`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/cdci/salt-names.js src/lib/meds/cdci/salt-names.test.js
git commit -m "feat: map CDCI ingredient names onto canonical salt names"
```

---

### Task 4: Brand match key

**Files:**
- Create: `src/lib/meds/cdci/brand-key.js`
- Test: `src/lib/meds/cdci/brand-key.test.js`

**Interfaces:**
- Consumes: `normalizeBrandName` from `../normalize`; `UNIT_PATTERN` from `./parse-generic`
- Produces: `brandKey(brandName: string) → { key: string, form: string }` — `key` is what goes in `brands.normalized_name`; `form` is the dose-form text after the last strength (`'oral tablet'`), `''` when the name has no strength

- [ ] **Step 1: Write the failing test**

Create `src/lib/meds/cdci/brand-key.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { brandKey } from './brand-key'
import { normalizeBrandName } from '../normalize'

describe('brandKey', () => {
  it('uses the product plus its strength, matching how users write it', () => {
    expect(brandKey('Dolo 650 mg oral tablet')).toEqual({ key: 'dolo 650', form: 'oral tablet' })
    expect(brandKey('Thyronorm 50 mcg oral tablet').key).toBe('thyronorm 50')
  })

  it('keeps only the first strength of a combination and reads the form after the last', () => {
    expect(brandKey('Combiflam 400 mg + 325 mg oral tablet')).toEqual({
      key: 'combiflam 400',
      form: 'oral tablet',
    })
    expect(brandKey('Amlopres L 5 mg + 5 mg oral tablet').key).toBe('amlopres l 5')
  })

  it('reads a concentration strength and the form that follows it', () => {
    expect(brandKey('Azithral 500 mg/vial powder for solution for injection')).toEqual({
      key: 'azithral 500',
      form: 'powder for solution for injection',
    })
  })

  it('normalises hyphens in the form', () => {
    expect(brandKey('Omez 20 mg gastro-resistant oral capsule').form).toBe(
      'gastro resistant oral capsule'
    )
  })

  it('keeps decimal strengths', () => {
    expect(brandKey('Alprax 0.5 mg oral tablet').key).toBe('alprax 0.5')
  })

  it('handles a brand name with no strength', () => {
    expect(brandKey('Livogen')).toEqual({ key: 'livogen', form: '' })
  })

  it('returns an empty key for empty input', () => {
    expect(brandKey('')).toEqual({ key: '', form: '' })
    expect(brandKey(null)).toEqual({ key: '', form: '' })
  })

  it('always produces a key the resolver would produce for the same text', () => {
    for (const name of [
      'Dolo 650 mg oral tablet',
      'Zerodol-SP 100 mg + 325 mg + 15 mg oral tablet',
      'C-Praz 20 mg oral capsule',
      'Livogen',
    ]) {
      const { key } = brandKey(name)
      expect(normalizeBrandName(key).normalized).toBe(key)
    }
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- cdci/brand-key`
Expected: FAIL — `Failed to load url ./brand-key`

- [ ] **Step 3: Implement**

Create `src/lib/meds/cdci/brand-key.js`:

```js
import { normalizeBrandName } from '../normalize'
import { UNIT_PATTERN } from './parse-generic'

const STRENGTH_SOURCE = `\\s\\d[\\d,]*(?:\\.\\d+)?\\s*(?:${UNIT_PATTERN})(?=\\s|$)`

/**
 * Derives the match key and dose form from a CDCI brand name.
 *
 * CDCI brand names read "<Product> <strength(s)> <dose form>", e.g.
 * "Combiflam 400 mg + 325 mg oral tablet". People write "Combiflam 400", so the
 * key is the product plus its FIRST strength, passed through the same
 * normalizeBrandName the resolver applies to user input. That guarantees the
 * loader's keys and the resolver's lookups agree.
 *
 * @returns {{ key: string, form: string }}
 */
export function brandKey(brandName) {
  const name = String(brandName ?? '').trim()
  const matches = [...name.matchAll(new RegExp(STRENGTH_SOURCE, 'gi'))]

  if (matches.length === 0) {
    return { key: normalizeBrandName(name).normalized, form: '' }
  }

  const first = matches[0]
  const last = matches[matches.length - 1]

  const head = name.slice(0, first.index)
  const firstNumber = /\d[\d,]*(?:\.\d+)?/.exec(first[0])[0].replace(/,/g, '')
  const form = name
    .slice(last.index + last[0].length)
    .trim()
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')

  return { key: normalizeBrandName(`${head} ${firstNumber}`).normalized, form }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- cdci/brand-key`
Expected: PASS, 8 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/cdci/brand-key.js src/lib/meds/cdci/brand-key.test.js
git commit -m "feat: CDCI brand match key shared with the resolver's normaliser"
```

---

### Task 5: CSV writer

**Files:**
- Create: `src/lib/meds/cdci/csv.js`
- Test: `src/lib/meds/cdci/csv.test.js`

**Interfaces:**
- Consumes: nothing
- Produces: `toCsv(rows: object[], columns: string[]) → string` — header plus one line per row, RFC 4180 quoting, `null`/`undefined` as an empty unquoted field (PostgreSQL `\copy ... csv` reads that as NULL)

- [ ] **Step 1: Write the failing test**

Create `src/lib/meds/cdci/csv.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('writes a header and one line per row in column order', () => {
    expect(toCsv([{ a: 1, b: 'x' }, { a: 2, b: 'y' }], ['b', 'a'])).toBe('b,a\nx,1\ny,2\n')
  })

  it('writes null and undefined as empty unquoted fields', () => {
    expect(toCsv([{ a: null, b: undefined }], ['a', 'b'])).toBe('a,b\n,\n')
  })

  it('quotes fields containing commas, quotes or newlines', () => {
    expect(toCsv([{ a: 'x, y', b: 'say "hi"', c: 'l1\nl2' }], ['a', 'b', 'c'])).toBe(
      'a,b,c\n"x, y","say ""hi""","l1\nl2"\n'
    )
  })

  it('keeps numbers, including zero, as text', () => {
    expect(toCsv([{ a: 0, b: 0.05 }], ['a', 'b'])).toBe('a,b\n0,0.05\n')
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- cdci/csv`
Expected: FAIL — `Failed to load url ./csv`

- [ ] **Step 3: Implement**

Create `src/lib/meds/cdci/csv.js`:

```js
/**
 * Minimal CSV writer for PostgreSQL's `\copy ... csv header`.
 * null/undefined become an empty unquoted field, which COPY reads as NULL.
 */
function csvField(value) {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** @param {object[]} rows  @param {string[]} columns  Property names, in output order. */
export function toCsv(rows, columns) {
  const lines = [columns.join(',')]
  for (const row of rows) lines.push(columns.map(c => csvField(row[c])).join(','))
  return lines.join('\n') + '\n'
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- cdci/csv`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/meds/cdci/csv.js src/lib/meds/cdci/csv.test.js
git commit -m "feat: CSV writer for psql copy"
```

---

### Task 6: Assemble the load set

**Files:**
- Create: `src/lib/meds/cdci/build-load-set.js`
- Test: `src/lib/meds/cdci/build-load-set.test.js`

**Interfaces:**
- Consumes: `parseGenericName`, `strengthToMg` (Task 2); `brandKey` (Task 4); `canonicalSaltName` (Task 3). Input rows are `parseTsv` output with these header names: brands `Identifier`, `Brand Name`, `Supplier Identifier`, `Generic Identifier`; generics `Identifier`, `Generic Name`; suppliers `Identifier`, `Supplier Name`.
- Produces:
  - `CDCI_CONFIDENCE = 0.95`
  - `buildLoadSet({ brands, generics, suppliers }) → { salts: string[], brands: Array<{cdciId, name, normalizedName, manufacturer: string|null, doseForm: string|null}>, brandSalts: Array<{cdciId, saltName, strengthMg: number|null, unit: string}>, report }`
  - `report`: `{ brandsInput, brandsLoaded, skipped: { noGeneric, unparseableGeneric, exactDuplicate }, renamedForCollision, multiIngredientBrands, brandSaltRows, saltsDistinct }`

Collision rule: when several products share one key, the oral tablet or capsule with the lowest identifier keeps the plain key; the others get the dose form appended, then the identifier if that still collides. Output is deterministic whatever the input order.

- [ ] **Step 1: Write the failing test**

Create `src/lib/meds/cdci/build-load-set.test.js`:

```js
import { describe, it, expect } from 'vitest'
import { buildLoadSet, CDCI_CONFIDENCE } from './build-load-set'

const generics = [
  { Identifier: 'G1', 'Generic Name': 'Acetaminophen 650 mg oral tablet' },
  { Identifier: 'G2', 'Generic Name': 'Acetaminophen 325 mg and ibuprofen 400 mg oral tablet' },
  { Identifier: 'G3', 'Generic Name': 'Azithromycin 500 mg oral tablet' },
  { Identifier: 'G4', 'Generic Name': 'Azithromycin 500 mg powder for solution for injection vial' },
  { Identifier: 'G5', 'Generic Name': 'Oral rehydration salts' },
  { Identifier: 'G6', 'Generic Name': 'Amoxicillin 100 mg/5 mL oral suspension' },
  { Identifier: 'G7', 'Generic Name': 'Levothyroxine sodium 50 microgram oral tablet' },
]

const suppliers = [
  { Identifier: 'S1', 'Supplier Name': 'Micro Labs Limited' },
  { Identifier: 'S2', 'Supplier Name': 'Sanofi India Limited' },
]

function brand(id, name, generic, supplier = 'S1') {
  return {
    Identifier: id,
    'Brand Name': name,
    'Supplier Identifier': supplier,
    'Generic Identifier': generic,
  }
}

function build(brands) {
  return buildLoadSet({ brands, generics, suppliers })
}

describe('buildLoadSet', () => {
  it('turns a single-ingredient brand into one brand row and one composition row', () => {
    const { brands, brandSalts, salts } = build([brand('100', 'Dolo 650 mg oral tablet', 'G1')])

    expect(brands).toEqual([
      {
        cdciId: '100',
        name: 'Dolo 650 mg oral tablet',
        normalizedName: 'dolo 650',
        manufacturer: 'Micro Labs Limited',
        doseForm: 'oral tablet',
      },
    ])
    expect(brandSalts).toEqual([
      { cdciId: '100', saltName: 'paracetamol', strengthMg: 650, unit: 'mg' },
    ])
    expect(salts).toEqual(['paracetamol'])
  })

  it('keeps every ingredient of a combination', () => {
    const { brandSalts, report } = build([brand('101', 'Combiflam 400 mg + 325 mg oral tablet', 'G2', 'S2')])
    expect(brandSalts.map(r => r.saltName).sort()).toEqual(['ibuprofen', 'paracetamol'])
    expect(report.multiIngredientBrands).toBe(1)
  })

  it('converts microgram strengths to mg and keeps the canonical salt name', () => {
    const { brandSalts } = build([brand('102', 'Thyronorm 50 mcg oral tablet', 'G7')])
    expect(brandSalts).toEqual([
      { cdciId: '102', saltName: 'levothyroxine', strengthMg: 0.05, unit: 'mg' },
    ])
  })

  it('leaves a concentration strength unknown and keeps its raw unit', () => {
    const { brandSalts } = build([brand('103', 'Moxy 100 mg/5 mL oral suspension', 'G6')])
    expect(brandSalts).toEqual([
      { cdciId: '103', saltName: 'amoxicillin', strengthMg: null, unit: 'mg/5ml' },
    ])
  })

  it('gives the oral tablet the plain key and renames the injection', () => {
    const { brands, report } = build([
      brand('201', 'Azithral 500 mg/vial powder for solution for injection', 'G4'),
      brand('200', 'Azithral 500 mg oral tablet', 'G3'),
    ])
    const byId = Object.fromEntries(brands.map(b => [b.cdciId, b.normalizedName]))
    expect(byId['200']).toBe('azithral 500')
    expect(byId['201']).toBe('azithral 500 powder for solution for injection')
    expect(report.renamedForCollision).toBe(1)
  })

  it('never produces two brands with the same normalized name', () => {
    const { brands } = build([
      brand('300', 'Azithral 500 mg oral tablet', 'G3'),
      brand('301', 'Azithral 500 mg film-coated oral tablet', 'G3'),
      brand('302', 'Azithral 500 mg oral tablet', 'G4'),
    ])
    const names = brands.map(b => b.normalizedName)
    expect(new Set(names).size).toBe(names.length)
  })

  it('skips an exact duplicate of the same name and generic', () => {
    const { brands, report } = build([
      brand('400', 'Dolo 650 mg oral tablet', 'G1'),
      brand('401', 'Dolo 650 mg oral tablet', 'G1'),
    ])
    expect(brands).toHaveLength(1)
    expect(report.skipped.exactDuplicate).toBe(1)
  })

  it('skips a brand whose generic is missing and does not load it with no salts', () => {
    const { brands, brandSalts, report } = build([
      brand('500', 'Ghost 10 mg oral tablet', 'G-MISSING'),
    ])
    expect(brands).toEqual([])
    expect(brandSalts).toEqual([])
    expect(report.skipped.noGeneric).toBe(1)
  })

  it('skips a brand whose generic does not parse', () => {
    const { brands, report } = build([brand('600', 'ORS Sachet', 'G5')])
    expect(brands).toEqual([])
    expect(report.skipped.unparseableGeneric).toBe(1)
  })

  it('uses null for a missing manufacturer', () => {
    const { brands } = build([brand('700', 'Dolo 650 mg oral tablet', 'G1', 'S-UNKNOWN')])
    expect(brands[0].manufacturer).toBeNull()
  })

  it('is deterministic regardless of input order', () => {
    const rows = [
      brand('800', 'Azithral 500 mg oral tablet', 'G3'),
      brand('801', 'Azithral 500 mg/vial powder for solution for injection', 'G4'),
      brand('802', 'Dolo 650 mg oral tablet', 'G1'),
    ]
    expect(build(rows)).toEqual(build([...rows].reverse()))
  })

  it('reports consistent totals', () => {
    const { report, brands, brandSalts, salts } = build([
      brand('900', 'Dolo 650 mg oral tablet', 'G1'),
      brand('901', 'Combiflam 400 mg + 325 mg oral tablet', 'G2'),
      brand('902', 'ORS Sachet', 'G5'),
    ])
    expect(report.brandsInput).toBe(3)
    expect(report.brandsLoaded).toBe(brands.length)
    expect(report.brandSaltRows).toBe(brandSalts.length)
    expect(report.saltsDistinct).toBe(salts.length)
    expect(CDCI_CONFIDENCE).toBeGreaterThan(0.9)
    expect(CDCI_CONFIDENCE).toBeLessThan(1)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test -- cdci/build-load-set`
Expected: FAIL — `Failed to load url ./build-load-set`

- [ ] **Step 3: Implement**

Create `src/lib/meds/cdci/build-load-set.js`:

```js
import { parseGenericName, strengthToMg } from './parse-generic'
import { brandKey } from './brand-key'
import { canonicalSaltName } from './salt-names'

/** Government-curated but unverified by us, so below the hand-checked seed's 1.0. */
export const CDCI_CONFIDENCE = 0.95

const isOralSolid = form => /\b(tablet|capsule)\b/.test(form) && !/injection/.test(form)

// CDCI identifiers are digit strings; compare by length then text so ordering
// stays numeric without relying on Number precision.
function compareIds(a, b) {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0)
}

/**
 * Assembles the rows to load from the CDCI master files. Pure: no I/O.
 *
 * A brand is loaded only when its generic parses completely. A half-understood
 * composition would reach the engine as a medicine with missing salts, so such
 * brands are skipped and counted in the report instead.
 *
 * @param {{brands: object[], generics: object[], suppliers: object[]}} masters
 *   Row objects from parseTsv for BrandMaster, GenericMaster, SupplierMaster.
 */
export function buildLoadSet({ brands, generics, suppliers }) {
  const genericById = new Map(generics.map(g => [g['Identifier'], g]))
  const supplierById = new Map(suppliers.map(s => [s['Identifier'], s['Supplier Name']]))

  const composition = new Map()
  const compositionOf = id => {
    if (!composition.has(id)) {
      const generic = genericById.get(id)
      composition.set(id, generic ? parseGenericName(generic['Generic Name']) : null)
    }
    return composition.get(id)
  }

  const report = {
    brandsInput: brands.length,
    brandsLoaded: 0,
    skipped: { noGeneric: 0, unparseableGeneric: 0, exactDuplicate: 0 },
    renamedForCollision: 0,
    multiIngredientBrands: 0,
    brandSaltRows: 0,
    saltsDistinct: 0,
  }

  const ordered = [...brands].sort((a, b) => compareIds(a['Identifier'], b['Identifier']))
  const seen = new Set()
  const candidates = []

  for (const b of ordered) {
    const genericId = b['Generic Identifier']
    if (!genericById.has(genericId)) {
      report.skipped.noGeneric++
      continue
    }
    const ingredients = compositionOf(genericId)
    if (!ingredients) {
      report.skipped.unparseableGeneric++
      continue
    }
    const duplicateKey = `${b['Brand Name'].toLowerCase()}|${genericId}`
    if (seen.has(duplicateKey)) {
      report.skipped.exactDuplicate++
      continue
    }
    seen.add(duplicateKey)

    const { key, form } = brandKey(b['Brand Name'])
    candidates.push({ brand: b, ingredients, key, form })
  }

  // Several products can share one match key (an injection and a tablet both
  // called "Azithral 500"). The oral solid keeps the plain key, since that is
  // what a prescription means; the others get the form appended.
  const groups = new Map()
  for (const c of candidates) {
    if (!groups.has(c.key)) groups.set(c.key, [])
    groups.get(c.key).push(c)
  }

  const taken = new Set()
  for (const [key, group] of groups) {
    group.sort(
      (a, b) =>
        Number(isOralSolid(b.form)) - Number(isOralSolid(a.form)) ||
        compareIds(a.brand['Identifier'], b.brand['Identifier'])
    )
    for (const c of group) {
      let name = key
      if (taken.has(name)) name = `${key} ${c.form}`.trim()
      if (taken.has(name)) name = `${key} ${c.brand['Identifier']}`
      taken.add(name)
      if (name !== key) report.renamedForCollision++
      c.normalizedName = name
    }
  }

  const salts = new Set()
  const brandRows = []
  const brandSalts = []

  for (const c of candidates) {
    const cdciId = c.brand['Identifier']
    brandRows.push({
      cdciId,
      name: c.brand['Brand Name'],
      normalizedName: c.normalizedName,
      manufacturer: supplierById.get(c.brand['Supplier Identifier']) || null,
      doseForm: c.form || null,
    })

    const seenSalts = new Set()
    for (const ing of c.ingredients) {
      const saltName = canonicalSaltName(ing.name)
      if (seenSalts.has(saltName)) continue
      seenSalts.add(saltName)
      salts.add(saltName)

      const mg = strengthToMg(ing.amount, ing.unit)
      brandSalts.push({
        cdciId,
        saltName,
        strengthMg: mg,
        unit: mg === null ? ing.unit : 'mg',
      })
    }
    if (seenSalts.size > 1) report.multiIngredientBrands++
  }

  report.brandsLoaded = brandRows.length
  report.brandSaltRows = brandSalts.length
  report.saltsDistinct = salts.size

  return { salts: [...salts].sort(), brands: brandRows, brandSalts, report }
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test -- cdci/build-load-set`
Expected: PASS, 12 tests.

- [ ] **Step 5: Run the whole suite**

Run: `npm test`
Expected: PASS, 133 tests across 15 files (84 existing plus 49 new).

- [ ] **Step 6: Commit**

```bash
git add src/lib/meds/cdci/build-load-set.js src/lib/meds/cdci/build-load-set.test.js
git commit -m "feat: assemble CDCI load set with skip report and collision handling"
```

---

### Task 7: Migration, loader script, and verified load

**Files:**
- Create: `db/migrations/002_cdci_support.sql`, `db/seed/004_cdci_load.sql`, `scripts/build-cdci-load.mjs`, `db/dev/scratch_stubs.sql`, `db/dev/verify_cdci_load.sql`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: `parseTsv` (Task 1), `buildLoadSet` (Task 6), `toCsv` (Task 5)
- Produces: tables `brands` (new columns `cdci_id text unique`, `dose_form text`; `source` now allows `'cdci'`), `patient_medications.resolution_source` now allows `'cdci'`; four generated files in `db/generated/` (git-ignored): `cdci_salts.csv`, `cdci_brands.csv`, `cdci_brand_salts.csv`, `cdci_report.json`

This task has no unit tests of its own: the pure logic is covered by Tasks 1–6, and what remains is SQL and file I/O, verified against the real data in a throwaway PostgreSQL. The data files are not in the repository (they are CC BY 4.0, large, and versioned by NRCeS). Download `CommonDrugCodesForIndia_FlatFilePackage.zip` from https://www.nrces.in/services/national-releases first.

- [ ] **Step 1: Ignore the generated output**

Append to `.gitignore`:

```
# Generated CDCI load files (large, reproducible)
db/generated/
```

- [ ] **Step 2: Write the migration**

Create `db/migrations/002_cdci_support.sql`:

```sql
-- Support for loading the Common Drug Codes for India (CDCI) brand catalogue.
-- Run after 001_medication_schema.sql. Safe to run twice.

alter table brands add column if not exists cdci_id   text unique;
alter table brands add column if not exists dose_form text;

-- 'cdci' joins the allowed sources: government-curated, below hand-verified 'seed'.
alter table brands drop constraint if exists brands_source_check;
alter table brands add constraint brands_source_check
  check (source in ('seed','cdci','llm','user_confirmed'));

alter table patient_medications drop constraint if exists patient_medications_resolution_source_check;
alter table patient_medications add constraint patient_medications_resolution_source_check
  check (resolution_source in ('seed','cdci','llm','user_confirmed','unresolved'));
```

- [ ] **Step 3: Write the loader**

Create `db/seed/004_cdci_load.sql`:

```sql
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
```

- [ ] **Step 4: Write the build script**

Create `scripts/build-cdci-load.mjs`:

```js
/**
 * Builds the CSV files and report that db/seed/004_cdci_load.sql loads.
 *
 * Usage:
 *   npx vite-node scripts/build-cdci-load.mjs <cdci-flat-file-dir> [out-dir]
 *
 * <cdci-flat-file-dir> holds BrandMaster.txt, GenericMaster.txt and SupplierMaster.txt
 * from the Common Drug Codes for India (Flat Files Package). out-dir defaults to
 * db/generated, which is git-ignored.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseTsv } from '../src/lib/meds/cdci/tsv.js'
import { buildLoadSet } from '../src/lib/meds/cdci/build-load-set.js'
import { toCsv } from '../src/lib/meds/cdci/csv.js'

const [inDir, outDir = 'db/generated'] = process.argv.slice(2)
if (!inDir) {
  console.error('usage: vite-node scripts/build-cdci-load.mjs <cdci-flat-file-dir> [out-dir]')
  process.exit(2)
}

const read = name => parseTsv(readFileSync(join(inDir, `${name}.txt`), 'utf8'))

const { salts, brands, brandSalts, report } = buildLoadSet({
  brands: read('BrandMaster'),
  generics: read('GenericMaster'),
  suppliers: read('SupplierMaster'),
})

mkdirSync(outDir, { recursive: true })
writeFileSync(join(outDir, 'cdci_salts.csv'), toCsv(salts.map(name => ({ name })), ['name']))
writeFileSync(
  join(outDir, 'cdci_brands.csv'),
  toCsv(brands, ['cdciId', 'name', 'normalizedName', 'manufacturer', 'doseForm'])
)
writeFileSync(
  join(outDir, 'cdci_brand_salts.csv'),
  toCsv(brandSalts, ['cdciId', 'saltName', 'strengthMg', 'unit'])
)
writeFileSync(join(outDir, 'cdci_report.json'), JSON.stringify(report, null, 2) + '\n')

console.log(JSON.stringify(report, null, 2))
```

- [ ] **Step 5: Extract the flat files and build the CSVs**

PowerShell:

```powershell
Expand-Archive -Path "$env:USERPROFILE\Downloads\CommonDrugCodesForIndia_FlatFilePackage.zip" -DestinationPath "$env:TEMP\cdci" -Force
npx vite-node scripts/build-cdci-load.mjs "$env:TEMP\cdci\CommonDrugCodesForIndia_FlatFilePackage"
```

Expected, for the June 2026 release (a newer release will differ slightly):

```json
{
  "brandsInput": 93911,
  "brandsLoaded": 92999,
  "skipped": { "noGeneric": 14, "unparseableGeneric": 64, "exactDuplicate": 834 },
  "renamedForCollision": 3528,
  "multiIngredientBrands": 28987,
  "brandSaltRows": 129544,
  "saltsDistinct": 1364
}
```

`brandsLoaded + noGeneric + unparseableGeneric + exactDuplicate` must equal `brandsInput`. If `unparseableGeneric` is much above 100, the grammar changed: inspect the failing generic names before going on.

- [ ] **Step 6: Add the local verification helpers**

Create `db/dev/scratch_stubs.sql`. It stands in for the Supabase tables the migration references and must never be run on Supabase:

```sql
-- LOCAL VERIFICATION ONLY. Never run this on Supabase: it fakes tables that
-- Supabase already provides (auth.users, patients, documents).
create schema if not exists auth;
create table if not exists auth.users(id uuid primary key default gen_random_uuid());
create or replace function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table if not exists patients(id uuid primary key default gen_random_uuid());
create table if not exists documents(id uuid primary key default gen_random_uuid());
```

Create `db/dev/verify_cdci_load.sql`:

```sql
\pset pager off
select source, count(*) from brands group by source order by source;
select (select count(*) from salts) salts,
       (select count(*) from brand_salts) comps,
       (select count(*) from interaction_rules) rules;
select 'orphan brands (no composition)' as check, count(*) from brands b
  where not exists (select 1 from brand_salts bs where bs.brand_id = b.id);
select 'seed brands untouched' as check, count(*) from brands where source = 'seed' and cdci_id is null;
select 'seed compositions' as check, count(*) from brand_salts bs join brands b on b.id = bs.brand_id where b.source = 'seed';
select 'acetaminophen/cholecalciferol/clavulanate salts (expect 0)' as check, count(*) from salts
  where name in ('acetaminophen','cholecalciferol','clavulanate potassium','warfarin sodium','metformin hydrochloride');
select 'curated salts keep their ceiling' as check, count(*) from salts where max_daily_mg is not null;
select 'brands per curated salt (paracetamol/warfarin/metformin)' as check, s.name, count(*) from brand_salts bs join salts s on s.id = bs.salt_id
  where s.name in ('paracetamol','warfarin','metformin') group by s.name order by s.name;
select 'dolo 650' as q, name, source, confidence from brands where normalized_name = 'dolo 650';
select 'azithral 500 variants' as q, normalized_name, dose_form from brands where normalized_name like 'azithral 500%' order by 2;
select 'combiflam' as q, normalized_name, source from brands where normalized_name like 'combiflam%' order by 2 limit 4;
select 'multi-ingredient brands (3+ salts)' as check, count(*) from (select brand_id from brand_salts group by brand_id having count(*) >= 3) t;
select 'null-strength compositions' as check, count(*) from brand_salts where strength_mg is null;
select 'trigram: dolo 65O vs best' as q, normalized_name, round(similarity(normalized_name, 'dolo 65o')::numeric, 2) sim from brands order by similarity(normalized_name, 'dolo 65o') desc limit 3;
select 'llm cap still enforced' as check, count(*) from pg_constraint where conname = 'llm_confidence_capped';
```

- [ ] **Step 7: Start a throwaway database and apply everything**

Use a container name that cannot be confused with any other project's database. The Supabase image is used because it ships `pg_trgm`; on Windows Git Bash, `MSYS_NO_PATHCONV=1` stops the shell rewriting `/tmp` paths.

```bash
export MSYS_NO_PATHCONV=1
docker run -d --name fd-meds-verify -e POSTGRES_PASSWORD=pw public.ecr.aws/supabase/postgres:17.6.1.127
docker cp db fd-meds-verify:/tmp/db
```

`docker cp db` also carries the generated CSVs, which sit in `db/generated/`. Wait about 10 seconds for the database to start, then apply:

```bash
docker exec -e PGPASSWORD=pw fd-meds-verify psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q \
  -f /tmp/db/dev/scratch_stubs.sql \
  -f /tmp/db/migrations/001_medication_schema.sql \
  -f /tmp/db/seed/001_salts.sql -f /tmp/db/seed/002_interaction_rules.sql -f /tmp/db/seed/003_brands.sql \
  -f /tmp/db/migrations/002_cdci_support.sql
docker exec -w /tmp/db/generated -e PGPASSWORD=pw fd-meds-verify psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
  -f /tmp/db/seed/004_cdci_load.sql
```

Expected from the loader: `COPY 1364`, `COPY 92999`, `COPY 129544`, then `INSERT 0 1326`, `INSERT 0 92969`, `INSERT 0 129514`, `COMMIT`. The brand insert is 30 below the CSV because 30 CDCI brands share a `normalized_name` with a seed brand and the seed wins; their compositions are skipped for the same reason.

- [ ] **Step 8: Verify the data**

```bash
docker exec -e PGPASSWORD=pw fd-meds-verify psql -h 127.0.0.1 -U supabase_admin -d postgres -f /tmp/db/dev/verify_cdci_load.sql
```

Expected (June 2026 release):

| Check | Expected |
|---|---|
| brands by source | `cdci 92969`, `seed 40` |
| salts / compositions / rules | `1365` / `129562` / `18` |
| orphan brands (no composition) | `0` |
| seed brands untouched | `40`, with `48` seed compositions |
| salts named `acetaminophen`, `cholecalciferol`, `clavulanate potassium`, `warfarin sodium`, `metformin hydrochloride` | `0` (aliases and suffix stripping merged them) |
| salts that kept a daily ceiling | `39` |
| brands per curated salt | `metformin 1200`, `paracetamol 4607`, `warfarin 12` |
| `dolo 650` | one row, `source seed`, `confidence 1.0` |
| `azithral 500%` | three rows: `azithral 500` (the seed), `azithral 500 film coated oral tablet`, `azithral 500 powder for solution for injection` |
| brands with 3 or more salts | `5891` |
| compositions with null strength | `25760` (liquids, creams, IU) |
| trigram `dolo 65o` best match | `dolo 650`, similarity about `0.64` |
| `llm_confidence_capped` constraint | `1` |

If the orphan count is above zero, a composition row failed to join: the likely cause is a salt name that differs between `cdci_salts.csv` and `cdci_brand_salts.csv`. Fix the cause in the parsing modules from Tasks 2–4; never add a manual salt row.

- [ ] **Step 9: Prove the load is idempotent**

```bash
docker exec -w /tmp/db/generated -e PGPASSWORD=pw fd-meds-verify psql -h 127.0.0.1 -U supabase_admin -d postgres -v ON_ERROR_STOP=1 \
  -f /tmp/db/seed/004_cdci_load.sql
```

Expected: `INSERT 0 0` three times, and the counts in Step 8 unchanged.

- [ ] **Step 10: Remove the container and commit**

```bash
docker rm -f fd-meds-verify
git add .gitignore db/migrations/002_cdci_support.sql db/seed/004_cdci_load.sql db/dev scripts/build-cdci-load.mjs
git commit -m "feat: CDCI brand catalogue loader with staged, idempotent SQL load"
```

Do NOT apply the migration or the load to the production Supabase project as part of this task. That is a separate decision for the project owner: run `002_cdci_support.sql` in the SQL editor, then `004_cdci_load.sql` with `psql` against the project's database connection string.

---

### Task 8: Record the decision, the attribution and the contract

**Files:**
- Create: `docs/DATA-SOURCES.md`, `src/lib/meds/cdci-contract.test.js`
- Modify: `docs/superpowers/specs/2026-08-10-medication-intelligence-design.md`, `docs/superpowers/plans/2026-08-10-medication-engine-core.md`, `docs/spikes/abdm-drug-registry.md`

**Interfaces:**
- Consumes: `resolveBrand` (`src/lib/meds/salt-resolver.js`), `checkInteractions` (`src/lib/meds/interactions.js`)
- Produces: the `'cdci'` source value recorded in the spec; attribution file required by the CC BY 4.0 licence

- [ ] **Step 1: Write the contract tests**

These two tests pin behaviour the loaded data depends on, so they pass as soon as they are written (the engine already behaves this way). That is deliberate: they guard the contract, they do not drive new code.

Create `src/lib/meds/cdci-contract.test.js`:

```js
import { describe, it, expect, vi } from 'vitest'
import { resolveBrand } from './salt-resolver'
import { checkInteractions } from './interactions'

// The CDCI loader relies on two behaviours of the existing engine. These tests pin
// them so a later change cannot silently break the loaded data.

describe('cdci source contract', () => {
  it('carries the cdci source and its 0.95 confidence through an exact match', async () => {
    const brand = {
      id: 'b1',
      name: 'Azithral 500 mg oral tablet',
      source: 'cdci',
      confidence: 0.95,
      salts: [{ saltId: 's1', name: 'azithromycin', strengthMg: 500, maxDailyMg: null }],
    }
    const deps = {
      findExact: vi.fn().mockResolvedValue(brand),
      findSimilar: vi.fn(),
      resolveWithLLM: vi.fn(),
      cacheBrand: vi.fn(),
    }

    const r = await resolveBrand('Tab Azithral 500', deps)

    expect(deps.findExact).toHaveBeenCalledWith('azithral 500')
    expect(r.status).toBe('resolved')
    expect(r.source).toBe('cdci')
    expect(r.confidence).toBe(0.95)
  })

  it('still detects a duplicate salt that has no daily ceiling', () => {
    const salt = { saltId: 's-new', name: 'some new salt', strengthMg: 100, maxDailyMg: null }
    const med = (id, rawName) => ({
      id,
      rawName,
      resolutionSource: 'cdci',
      resolutionConfidence: 0.95,
      frequencyPerDay: 2,
      salts: [salt],
    })

    const [finding] = checkInteractions([med('m1', 'Brand A'), med('m2', 'Brand B')], [])

    expect(finding.type).toBe('duplicate_salt')
    expect(finding.severity).toBe('moderate')
    expect(finding.details.totalDailyMg).toBe(400)
    expect(finding.details.maxDailyMg).toBeNull()
    expect(finding.confidence).toBe(0.95)
  })
})
```

- [ ] **Step 2: Run them**

Run: `npm test -- cdci-contract`
Expected: PASS, 2 tests. If either fails, the engine changed after this plan was written: fix the engine, not the test.

- [ ] **Step 3: Widen the vocabulary in the M0–M3 plan**

In `docs/superpowers/plans/2026-08-10-medication-engine-core.md`, replace

```
- **Resolution source vocabulary:** exactly `'seed' | 'llm' | 'user_confirmed' | 'unresolved'`.
```

with

```
- **Resolution source vocabulary:** exactly `'seed' | 'cdci' | 'llm' | 'user_confirmed' | 'unresolved'`. (`'cdci'` added by the CDCI loader plan, 2026-10-06.)
```

- [ ] **Step 4: Update the spec's data model**

In `docs/superpowers/specs/2026-08-10-medication-intelligence-design.md`, replace

```
  manufacturer     text,
  source           text not null check (source in ('seed','llm','user_confirmed')),
```

with

```
  manufacturer     text,
  cdci_id          text unique,                -- CDCI brand identifier; null for seed/llm rows
  dose_form        text,                       -- 'oral tablet', 'powder for solution for injection'
  source           text not null check (source in ('seed','cdci','llm','user_confirmed')),
```

and, in the `patient_medications` table, replace the text

```
('seed','llm','user_confirmed','unresolved')),
```

with

```
('seed','cdci','llm','user_confirmed','unresolved')),
```

(keep the existing leading spaces on that line).

- [ ] **Step 5: Append the decision record to the spec**

Append to the end of `docs/superpowers/specs/2026-08-10-medication-intelligence-design.md`:

```markdown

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
whose name lists every ingredient, and the June 2026 release holds 93,911 brands, 10,305
generics and 3,283 substances.

**What is loaded.** One `brands` row per CDCI brand (`source 'cdci'`, `confidence 0.95`), one
`brand_salts` row per ingredient, and a `salts` row for every distinct ingredient. Ingredient
names are mapped onto the seed vocabulary (`acetaminophen` → `paracetamol`) and stripped of
counter-ions (`pantoprazole sodium` → `pantoprazole`) so loaded brands meet the existing
interaction rules. Brands whose generic is missing or does not parse completely are skipped
and counted, never loaded with partial salts. A CDCI brand whose `normalized_name` already
exists is not inserted: hand-verified seed brands win. For the June 2026 release the loader
loads 92,999 of 93,911 brands (99.0%).

**Strength policy.** Only plain mass units become `strength_mg`. Concentrations, international
units and percentages load with a null strength and their raw unit, so the engine reports
unknown exposure rather than a wrong figure (about one composition in five).

**Known limits.**
- CDCI holds no interaction severity data: only 321 of 10,305 generics carry a free-text
  "Interaction with Drugs" note at drug-class level. Interaction rules and daily ceilings stay
  hand-curated, and their source labels remain to be verified.
- A strength-less name ("Tab Crocin") matches several strengths by trigram similarity and
  returns `needs_confirmation`; it is never silently resolved to one strength.
- Loaded salts have no `max_daily_mg` (null) except the 39 curated ones. Duplicate detection
  still works without a ceiling; the over-the-limit escalation does not.
- CDCI states no warranty of accuracy, and every licence status is `UNKNOWN`.
```

- [ ] **Step 6: Correct the ABDM spike**

The first draft of the spike concluded "no public access" from desk research alone. Hands-on checks showed the website search is public while the API is not. Replace the entire contents of `docs/spikes/abdm-drug-registry.md` with:

```markdown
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
```

- [ ] **Step 7: Write the attribution file**

Create `docs/DATA-SOURCES.md`:

```markdown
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

- Source: https://www.nrces.in/services/national-releases (June 2026 release).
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
```

- [ ] **Step 8: Run the whole suite**

Run: `npm test`
Expected: PASS, 135 tests across 16 files.

- [ ] **Step 9: Commit**

```bash
git add docs/DATA-SOURCES.md docs/spikes/abdm-drug-registry.md docs/superpowers/specs/2026-08-10-medication-intelligence-design.md docs/superpowers/plans/2026-08-10-medication-engine-core.md src/lib/meds/cdci-contract.test.js
git commit -m "docs: record CDCI as the brand catalogue source, with attribution and contract tests"
```

---

## Done criteria

- [ ] `npm test` passes with 135 tests across 16 files
- [ ] `npx vite-node scripts/build-cdci-load.mjs <dir>` reports `brandsLoaded + skipped.* = brandsInput` and `unparseableGeneric` under 100
- [ ] In a throwaway database: 0 orphan brands, the 40 seed brands and their 48 compositions untouched, and a second load inserts 0 rows
- [ ] `docs/DATA-SOURCES.md` carries the CDCI attribution
- [ ] No file in `src/lib/meds/cdci/` imports `node:*`, Supabase, Groq or `fetch`. Verify:

```bash
grep -rlE "node:|supabase|groq|fetch\(" src/lib/meds/cdci/ --include=*.js | grep -v test
```

Expected: no output.

## Next plan

M4–M5 (API routes, `process-document` extension, `/patients/[id]/meds` UI) needs the DB-backed `findExact` and `findSimilar` that use `brands.normalized_name` and `pg_trgm`, and should retune the 0.85 / 0.45 trigram thresholds against this catalogue. A measured resolution-rate study (what share of real prescription names resolve exactly, by trigram, or not at all) is the natural thesis result and needs this catalogue loaded in a real database first.

---

## Addendum: fix pass after the fresh review (2026-10-06)

A fresh reviewer found data-quality problems in the code this plan produced. They were fixed in
one test-first pass; the code in Tasks 2–6 above is the **pre-fix version** and the repository
holds the fixed one. What changed, and the figures that replace the ones in Task 7:

- **Ambiguous names (C1, I1):** products sharing a key that disagree on any salt or strength no
  longer give anyone the plain key; each is named after its own ingredients (`seradol 10
  haloperidol 10`). `buildLoadSet` reports `ambiguousKeys` and `ambiguousBrands`.
- **Normalised names (I5):** every stored `normalized_name` is passed through `normalizeBrandName`.
  A renamed injection is therefore `azithral 500 powder for solution for` (the word "injection"
  is a form word the normaliser removes), not `... for solution for injection`.
- **Salt names (I2, I3):** more aliases (`serrapeptase`, `prednisolone acetate`, `valproic acid`,
  `terbutaline sulfate` and others); `hyclate`, `tromethamine` and `micronized` stripped; a strip
  word is never removed when it would leave a bare cation or prefix (`ferrous fumarate`,
  `dimethyl fumarate`, `lithium succinate`, `chloral hydrate`).
- **Strengths (I4):** two ingredients mapping to one salt have their mg strengths summed.
- **Cross-check (M3):** a brand is skipped when its parsed ingredient count differs from the
  source's own substance count (`skipped.ingredientCountMismatch`, 0 on this data).
- **Resolver (I6):** a fuzzy match is never auto-accepted when the query has no strength but the
  matched brand does (`strengthMissing`). `Dolo 65O` now asks for confirmation.
- **Deferred minors:** micrograms keyed as printed (I7), doubled-number keys, nested
  `(as (S)-...)` names, brands with unusual strength units, and a CDCI row never replacing an
  existing LLM-cached row.

Replacement expectations for Task 7 (2026-10-06 download):

| Item | Was | Now |
|---|---|---|
| `brandsLoaded` | 92,999 | 92,999 |
| `skipped` | noGeneric 14, unparseableGeneric 64, exactDuplicate 834 | the same, plus `ingredientCountMismatch 0` |
| `ambiguousKeys` / `ambiguousBrands` | not reported | 958 / 1,998 |
| `renamedForCollision` | 3,528 | 4,486 |
| `multiIngredientBrands` | 28,987 | 28,882 |
| `brandSaltRows` | 129,544 | 129,439 |
| `saltsDistinct` | 1,364 | 1,350 |
| loader inserts (salts / brands / compositions) | 1,326 / 92,969 / 129,514 | 1,311 / 92,970 / 129,410 |
| database totals (salts / compositions) | 1,365 / 129,562 | 1,350 / 129,458 |
| cdci brand rows | 92,969 | 92,970 |

Everything else in Task 7's verification table is unchanged. Test counts: 153 tests across 18 files.
