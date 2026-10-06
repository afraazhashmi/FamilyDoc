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
