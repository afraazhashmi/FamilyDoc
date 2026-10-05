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
