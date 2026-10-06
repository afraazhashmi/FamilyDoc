import { normalizeBrandName } from '../normalize'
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

const round = n => Number(n.toFixed(9))

/**
 * One row per canonical salt. When two ingredients map to the same salt (for
 * example "ciprofloxacin (as hydrochloride)" plus "ciprofloxacin") their
 * strengths are summed; if either is not a plain mg figure the strength becomes
 * unknown rather than keeping only the first.
 */
function toComposition(ingredients) {
  const bySalt = new Map()
  for (const ing of ingredients) {
    const saltName = canonicalSaltName(ing.name)
    const mg = strengthToMg(ing.amount, ing.unit)
    const existing = bySalt.get(saltName)

    if (!existing) {
      bySalt.set(saltName, {
        saltName,
        strengthMg: mg,
        unit: mg === null ? ing.unit : 'mg',
        amount: ing.amount,
        rawUnit: ing.unit,
      })
    } else if (existing.strengthMg !== null && mg !== null) {
      existing.strengthMg = round(existing.strengthMg + mg)
    } else {
      existing.strengthMg = null
      existing.unit = existing.rawUnit
    }
  }
  return [...bySalt.values()]
}

/** Two products agree only when every salt and every strength is the same. */
function signatureOf(composition) {
  return composition
    .map(r => `${r.saltName}:${r.strengthMg ?? `${r.amount}${r.rawUnit}`}`)
    .sort()
    .join('|')
}

/** Ingredient words that tell two products with one key apart: "haloperidol 10". */
function wordsOf(composition) {
  return composition.map(r => `${r.saltName} ${r.amount}`).join(' ')
}

/**
 * Assembles the rows to load from the CDCI master files. Pure: no I/O.
 *
 * A brand is loaded only when its generic parses completely and the parsed
 * ingredient count agrees with the source's own substance count. A half-understood
 * composition would reach the engine as a medicine with missing salts, so such
 * brands are skipped and counted in the report instead.
 *
 * @param {{brands: object[], generics: object[], suppliers: object[]}} masters
 *   Row objects from parseTsv for BrandMaster, GenericMaster, SupplierMaster.
 */
export function buildLoadSet({ brands, generics, suppliers }) {
  const genericById = new Map(generics.map(g => [g['Identifier'], g]))
  const supplierById = new Map(suppliers.map(s => [s['Identifier'], s['Supplier Name']]))

  const cache = new Map()
  const compositionOf = id => {
    if (cache.has(id)) return cache.get(id)

    const generic = genericById.get(id)
    const ingredients = generic ? parseGenericName(generic['Generic Name']) : null
    let result
    if (!ingredients) {
      result = { reason: 'unparseableGeneric' }
    } else {
      const substanceIds = (generic['Substance Identifier'] ?? '').split('+').filter(Boolean)
      result =
        substanceIds.length > 0 && substanceIds.length !== ingredients.length
          ? { reason: 'ingredientCountMismatch' }
          : { composition: toComposition(ingredients) }
    }
    cache.set(id, result)
    return result
  }

  const report = {
    brandsInput: brands.length,
    brandsLoaded: 0,
    skipped: { noGeneric: 0, unparseableGeneric: 0, ingredientCountMismatch: 0, exactDuplicate: 0 },
    ambiguousKeys: 0,
    ambiguousBrands: 0,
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
    const result = compositionOf(genericId)
    if (!result.composition) {
      report.skipped[result.reason]++
      continue
    }
    const duplicateKey = `${b['Brand Name'].toLowerCase()}|${genericId}`
    if (seen.has(duplicateKey)) {
      report.skipped.exactDuplicate++
      continue
    }
    seen.add(duplicateKey)

    const { key, form } = brandKey(b['Brand Name'])
    candidates.push({
      brand: b,
      composition: result.composition,
      signature: signatureOf(result.composition),
      words: wordsOf(result.composition),
      key,
      form,
    })
  }

  // Several products can share one match key. Where they are the same medicine
  // (a tablet and a film-coated tablet) the first oral solid keeps the plain key.
  // Where they disagree on a salt or a strength, NOBODY keeps it: the resolver
  // would otherwise answer "Seradol 10" with whichever product has the lowest
  // identifier, silently, at 0.95 confidence. Those products get names that carry
  // their ingredients, so a lookup falls through to a confirmation prompt.
  const groups = new Map()
  for (const c of candidates) {
    if (!groups.has(c.key)) groups.set(c.key, [])
    groups.get(c.key).push(c)
  }

  const taken = new Set()
  const claim = (options, id) => {
    for (const raw of options) {
      // Store exactly what the resolver's own normaliser would produce for it.
      const name = normalizeBrandName(raw).normalized
      if (name && !taken.has(name)) {
        taken.add(name)
        return name
      }
    }
    throw new Error(`could not derive a unique normalized name for brand ${id}`)
  }

  for (const [key, group] of groups) {
    group.sort(
      (a, b) =>
        Number(isOralSolid(b.form)) - Number(isOralSolid(a.form)) ||
        compareIds(a.brand['Identifier'], b.brand['Identifier'])
    )

    const oral = group.filter(c => isOralSolid(c.form))
    const decisive = oral.length > 0 ? oral : group
    const ambiguous = new Set(decisive.map(c => c.signature)).size > 1
    if (ambiguous) {
      report.ambiguousKeys++
      report.ambiguousBrands += group.length
    }

    for (const c of group) {
      const id = c.brand['Identifier']
      const options = ambiguous
        ? [`${key} ${c.words}`, `${key} ${c.words} ${c.form}`, `${key} ${id}`]
        : [key, `${key} ${c.form}`, `${key} ${id}`]
      c.normalizedName = claim(options, id)
      if (c.normalizedName !== key) report.renamedForCollision++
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

    for (const r of c.composition) {
      salts.add(r.saltName)
      brandSalts.push({ cdciId, saltName: r.saltName, strengthMg: r.strengthMg, unit: r.unit })
    }
    if (c.composition.length > 1) report.multiIngredientBrands++
  }

  report.brandsLoaded = brandRows.length
  report.brandSaltRows = brandSalts.length
  report.saltsDistinct = salts.size

  return { salts: [...salts].sort(), brands: brandRows, brandSalts, report }
}
