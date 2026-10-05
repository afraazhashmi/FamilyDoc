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
    // normalizeBrandName drops the form word "injection"; the stored name must be
    // exactly what the resolver's own normaliser would produce.
    expect(byId['201']).toBe('azithral 500 powder for solution for')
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
