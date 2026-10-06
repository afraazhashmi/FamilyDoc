import { describe, it, expect } from 'vitest'
import { printedSaltName, toMg, lookupName, verifyStrip, compareSalts } from './strip-verify'

const dolo = {
  id: 'b-dolo', name: 'Dolo 650', source: 'cdci', confidence: 0.95,
  salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
}
const resolved = brand => ({ status: 'resolved', brand, salts: brand.salts })
const unresolved = { status: 'unresolved', brand: null, candidate: null, salts: [] }
const known = new Map([
  ['paracetamol', { saltId: 's-para', name: 'paracetamol', maxDailyMg: 3000 }],
  ['ibuprofen', { saltId: 's-ibu', name: 'ibuprofen', maxDailyMg: 2400 }],
])
const printed = (composition, brandName = 'Dolo 650') => ({ brandName, strengthText: null, composition })

describe('printedSaltName', () => {
  it('drops pharmacopoeia suffixes and maps synonyms', () => {
    expect(printedSaltName('Paracetamol IP')).toBe('paracetamol')
    expect(printedSaltName('Ibuprofen B.P.')).toBe('ibuprofen')
    expect(printedSaltName('Acetaminophen USP')).toBe('paracetamol')
    expect(printedSaltName('Pantoprazole Sodium IP')).toBe('pantoprazole')
  })
  it('returns an empty string for junk', () => {
    expect(printedSaltName(null)).toBe('')
    expect(printedSaltName('   ')).toBe('')
  })
})

describe('toMg', () => {
  it('converts plain mass units', () => {
    expect(toMg(650, 'mg')).toBe(650)
    expect(toMg(0.65, 'g')).toBeCloseTo(650)
    expect(toMg(250, 'mcg')).toBeCloseTo(0.25)
    expect(toMg(250, 'µg')).toBeCloseTo(0.25)
  })
  it('refuses concentrations, IU and missing values', () => {
    expect(toMg(200, 'mg/5ml')).toBeNull()
    expect(toMg(1000, 'iu')).toBeNull()
    expect(toMg(null, 'mg')).toBeNull()
    expect(toMg(650, null)).toBeNull()
  })
})

describe('lookupName', () => {
  it('adds a bare number from the strength text when the brand has none', () => {
    expect(lookupName({ brandName: 'Crocin', strengthText: '500 mg' })).toBe('Crocin 500')
  })
  it('leaves a brand that already carries a number alone', () => {
    expect(lookupName({ brandName: 'Dolo 650', strengthText: '650 mg' })).toBe('Dolo 650')
  })
  it('returns the brand alone when there is no strength text', () => {
    expect(lookupName({ brandName: 'Combiflam', strengthText: null })).toBe('Combiflam')
  })
})

describe('compareSalts', () => {
  it('returns nothing for equal lists regardless of order', () => {
    const a = [{ name: 'paracetamol', strengthMg: 325 }, { name: 'ibuprofen', strengthMg: 400 }]
    const b = [{ name: 'ibuprofen', strengthMg: 400 }, { name: 'paracetamol', strengthMg: 325 }]
    expect(compareSalts(a, b)).toEqual([])
  })
  it('tolerates float noise but not a real strength gap', () => {
    expect(compareSalts([{ name: 'x', strengthMg: 650.000001 }], [{ name: 'x', strengthMg: 650 }])).toEqual([])
    expect(compareSalts([{ name: 'x', strengthMg: 500 }], [{ name: 'x', strengthMg: 650 }])).toHaveLength(1)
  })
})

describe('verifyStrip', () => {
  it('verifies a matching composition, ignoring suffixes and unit spelling', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol IP', strength: 0.65, unit: 'g' }]), resolved(dolo), known)
    expect(v.outcome).toBe('verified')
    expect(v.brand.id).toBe('b-dolo')
    expect(v.differences).toEqual([])
  })

  it('verifies through a synonym', () => {
    const v = verifyStrip(printed([{ salt: 'Acetaminophen', strength: 650, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('verified')
  })

  it('reports a strength mismatch and keeps both sides', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol', strength: 500, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('mismatch')
    expect(v.differences).toEqual([{ name: 'paracetamol', kind: 'strength', printedMg: 500, dbMg: 650 }])
  })

  it('resolves printed salts to ids even on a mismatch, so the printed side can be chosen', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol', strength: 500, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('mismatch')
    expect(v.usableSalts).toEqual([{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }])
    expect(v.excludedSalts).toEqual([])
  })

  it('reports an extra printed salt and a missing one', () => {
    const extra = verifyStrip(printed([
      { salt: 'Paracetamol', strength: 650, unit: 'mg' },
      { salt: 'Ibuprofen', strength: 400, unit: 'mg' },
    ]), resolved(dolo), known)
    expect(extra.outcome).toBe('mismatch')
    expect(extra.differences.map(d => d.kind)).toEqual(['extra'])

    const missing = verifyStrip(printed([{ salt: 'Ibuprofen', strength: 400, unit: 'mg' }]), resolved(dolo), known)
    expect(missing.outcome).toBe('mismatch')
    expect(missing.differences.map(d => `${d.kind}:${d.name}`).sort()).toEqual(['extra:ibuprofen', 'missing:paracetamol'])
  })

  it('does not treat an unknown strength on either side as a mismatch', () => {
    const noDbStrength = { ...dolo, salts: [{ ...dolo.salts[0], strengthMg: null }] }
    const v = verifyStrip(printed([{ salt: 'Paracetamol', strength: 650, unit: 'mg' }]), resolved(noDbStrength), known)
    expect(v.outcome).toBe('verified')
    const v2 = verifyStrip(printed([{ salt: 'Paracetamol', strength: 5, unit: 'mg/ml' }]), resolved(dolo), known)
    expect(v2.outcome).toBe('verified')
  })

  it('compares against a fuzzy candidate and flags that it did', () => {
    const v = verifyStrip(
      printed([{ salt: 'Paracetamol', strength: 650, unit: 'mg' }], 'Dolo 65O'),
      { status: 'needs_confirmation', brand: null, candidate: dolo, salts: [] },
      known
    )
    expect(v.outcome).toBe('verified')
    expect(v.viaCandidate).toBe(true)
  })

  it('returns printed_only for an unknown brand with known salts', () => {
    const v = verifyStrip(printed([{ salt: 'Paracetamol IP', strength: 500, unit: 'mg' }], 'Newbrand'), unresolved, known)
    expect(v.outcome).toBe('printed_only')
    expect(v.usableSalts).toEqual([{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }])
    expect(v.excludedSalts).toEqual([])
  })

  it('excludes printed salts that are not in our salt table instead of inventing them', () => {
    const v = verifyStrip(printed([
      { salt: 'Paracetamol', strength: 500, unit: 'mg' },
      { salt: 'Mysteriumcin', strength: 10, unit: 'mg' },
    ], 'Newbrand'), unresolved, known)
    expect(v.outcome).toBe('printed_only')
    expect(v.excludedSalts).toEqual(['mysteriumcin'])
    expect(v.usableSalts.map(s => s.name)).toEqual(['paracetamol'])
  })

  it('is unreadable when no printed salt is in our table', () => {
    const v = verifyStrip(printed([{ salt: 'Mysteriumcin', strength: 10, unit: 'mg' }], 'Newbrand'), unresolved, known)
    expect(v.outcome).toBe('unreadable')
    expect(v.reason).toBe('no_known_salts')
  })

  it('is database_only when the brand is found but nothing is printed to compare', () => {
    const v = verifyStrip(printed([]), resolved(dolo), known)
    expect(v.outcome).toBe('database_only')
    expect(v.brand.id).toBe('b-dolo')
  })

  it('is unreadable when nothing usable was read', () => {
    const v = verifyStrip({ brandName: null, strengthText: null, composition: [] }, unresolved, known)
    expect(v.outcome).toBe('unreadable')
    expect(v.reason).toBe('nothing_readable')
  })

  it('ignores composition rows with no salt name', () => {
    const v = verifyStrip(printed([{ salt: '', strength: 650, unit: 'mg' }]), resolved(dolo), known)
    expect(v.outcome).toBe('database_only')
  })
})
