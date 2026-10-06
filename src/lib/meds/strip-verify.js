import { canonicalSaltName } from './cdci/salt-names'

/**
 * Compares what a medicine strip says it contains with what our database says
 * the brand contains. Pure: no I/O. Both sides are mapped into one salt
 * vocabulary first, so "Paracetamol IP" and "acetaminophen" meet.
 */

// Marks printed after an ingredient ('Paracetamol IP', 'Potassium Clavulanate Diluted IP').
const TRAILING_MARKS = new Set(['ip', 'bp', 'usp', 'nf', 'ph', 'eur', 'diluted'])

// Spellings printed on Indian strips that the catalogue writes differently.
const PRINTED_ALIASES = new Map([
  ['amoxycillin', 'amoxicillin'],
  ['potassium clavulanate', 'clavulanic acid'],
])

// Salt-form words that may follow the active moiety ('Atorvastatin Calcium').
const FORM_WORDS = new Set([
  'calcium', 'magnesium', 'sodium', 'potassium', 'hydrochloride', 'hcl',
  'trihydrate', 'dihydrate', 'sesquihydrate', 'monohydrate', 'hydrate',
  'besylate', 'maleate', 'succinate', 'tartrate', 'fumarate', 'mesylate',
])

const UNIT_TO_MG = {
  mg: 1, mgs: 1, milligram: 1, milligrams: 1,
  g: 1000, gm: 1000, gms: 1000, gram: 1000, grams: 1000,
  mcg: 0.001, mcgs: 0.001, 'µg': 0.001, ug: 0.001, microgram: 0.001, micrograms: 0.001,
}

// Strengths closer than this fraction agree ('0.65 g' vs '650 mg' float noise).
const TOLERANCE = 0.01

export function printedSaltName(raw) {
  const words = String(raw ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ') // '(as dihydrate)', '(Cholecalciferol)'
    .replace(/\b(?:eq|equiv|equivalent)\b\.?\s*(?:to)?.*$/, ' ') // 'eq. to anhydrous'
    .replace(/\./g, '') // 'B.P.' → 'bp', 'I.P.' → 'ip'
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  while (words.length > 1 && TRAILING_MARKS.has(words[words.length - 1])) words.pop()
  const name = words.join(' ')
  if (!name) return ''
  const canonical = canonicalSaltName(name)
  return PRINTED_ALIASES.get(canonical) ?? canonical
}

export function toMg(strength, unit) {
  if (typeof strength !== 'number' || !Number.isFinite(strength)) return null
  const key = String(unit ?? '').toLowerCase().replace(/\./g, '').trim()
  const factor = UNIT_TO_MG[key]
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

/** Maps a printed name onto a name we hold by dropping a trailing salt-form word, never inventing one. */
function reconcile(name, reference) {
  if (reference.has(name)) return name
  const words = name.split(' ')
  while (words.length > 1 && FORM_WORDS.has(words[words.length - 1])) {
    words.pop()
    const shorter = words.join(' ')
    if (reference.has(shorter)) return shorter
  }
  return name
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

  // A fuzzy candidate is only usable if the resolver did not refuse it over strength: "Dolo 500"
  // must never be treated as "Dolo 650", because the wrong mg would flow into exposure maths.
  const isCandidate = dbMatch?.status === 'needs_confirmation'
  const refused = isCandidate && (dbMatch.strengthMismatch || dbMatch.strengthMissing)
  const viaCandidate = isCandidate && !refused
  const dbBrand = dbMatch?.status === 'resolved'
    ? dbMatch.brand
    : viaCandidate ? dbMatch.candidate : null

  if (printedSalts.length === 0) {
    if (!dbBrand) return result('unreadable', { reason: 'nothing_readable' })
    // A candidate with nothing printed to confirm it is only a guess from the name.
    if (viaCandidate) return result('unreadable', { reason: 'unconfirmed_candidate' })
    return result('database_only', { brand: dbBrand })
  }

  // Only salts we actually hold may count; resolved for every outcome so a user
  // who prefers the printed side of a mismatch has salt ids to save.
  const knownKeys = new Set(knownSalts ? knownSalts.keys() : [])
  const usableSalts = []
  const excludedSalts = []
  for (const s of printedSalts) {
    const hit = knownSalts?.get(reconcile(s.name, knownKeys))
    if (hit) usableSalts.push({ saltId: hit.saltId, name: hit.name, strengthMg: s.strengthMg, maxDailyMg: hit.maxDailyMg ?? null })
    else excludedSalts.push(s.name)
  }

  if (dbBrand) {
    const reference = (dbBrand.salts ?? []).map(s => ({ name: s.name, strengthMg: s.strengthMg ?? null }))
    const dbNames = new Set(reference.map(s => s.name))
    const comparable = printedSalts.map(s => ({ name: reconcile(s.name, dbNames), strengthMg: s.strengthMg }))
    const differences = compareSalts(comparable, reference)

    // "Verified" needs every strength on both sides: an unreadable or unknown strength cannot confirm one.
    const refStrength = new Map(reference.map(s => [s.name, s.strengthMg]))
    const allStrengthsKnown = comparable.every(s => s.strengthMg != null && refStrength.get(s.name) != null)
    const outcome = differences.length > 0 ? 'mismatch' : allStrengthsKnown ? 'verified' : 'database_only'

    return result(outcome, { brand: dbBrand, viaCandidate, printedSalts, usableSalts, excludedSalts, differences })
  }

  if (usableSalts.length === 0) {
    return result('unreadable', { printedSalts, excludedSalts, reason: 'no_known_salts' })
  }
  return result('printed_only', { printedSalts, usableSalts, excludedSalts })
}
