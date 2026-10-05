import { describe, it, expect } from 'vitest'
import { buildLoadSet } from './build-load-set'
import { normalizeBrandName } from '../normalize'

// Regression tests from the CDCI review (findings C1, I1, I4, I5, M3).

const generics = [
  { Identifier: 'H1', 'Generic Name': 'Haloperidol 10 mg oral tablet', 'Substance Identifier': 'X1' },
  { Identifier: 'P1', 'Generic Name': 'Serrapeptase 10 mg oral tablet', 'Substance Identifier': 'X2' },
  {
    Identifier: 'R1',
    'Generic Name': 'Ramipril 5 mg and hydrochlorothiazide 12.5 mg oral tablet',
    'Substance Identifier': 'X3+X4',
  },
  {
    Identifier: 'R2',
    'Generic Name': 'Ramipril 2.5 mg and hydrochlorothiazide 12.5 mg oral tablet',
    'Substance Identifier': 'X3+X4',
  },
  { Identifier: 'A1', 'Generic Name': 'Azithromycin 500 mg oral tablet', 'Substance Identifier': 'X5' },
  {
    Identifier: 'A2',
    'Generic Name': 'Azithromycin 500 mg powder for solution for injection vial',
    'Substance Identifier': 'X5',
  },
  {
    Identifier: 'C1',
    'Generic Name':
      'Ciprofloxacin (as ciprofloxacin hydrochloride) 574.9 mg and ciprofloxacin 425.2 mg prolonged-release oral tablet',
    'Substance Identifier': 'X6+X7',
  },
  {
    Identifier: 'M1',
    'Generic Name': 'Paracetamol 500 mg and caffeine 30 mg oral tablet',
    'Substance Identifier': 'X8',
  },
]

const suppliers = [{ Identifier: 'S1', 'Supplier Name': 'Acme Pharma' }]

function brand(id, name, generic) {
  return {
    Identifier: id,
    'Brand Name': name,
    'Supplier Identifier': 'S1',
    'Generic Identifier': generic,
  }
}

const build = brands => buildLoadSet({ brands, generics, suppliers })

describe('same name, different drug (C1)', () => {
  const brands = [
    brand('10', 'Seradol 10 mg oral tablet', 'H1'),
    brand('11', 'Seradol 10 mg oral tablet', 'P1'),
  ]

  it('gives neither product the plain key', () => {
    const result = build(brands)
    expect(result.brands.map(b => b.normalizedName)).not.toContain('seradol 10')
    expect(result.report.ambiguousKeys).toBe(1)
    expect(result.report.ambiguousBrands).toBe(2)
  })

  it('names each product after its own ingredients', () => {
    const names = Object.fromEntries(build(brands).brands.map(b => [b.cdciId, b.normalizedName]))
    expect(names['10']).toContain('haloperidol')
    expect(names['11']).toContain('serratiopeptidase')
    expect(names['10']).not.toBe(names['11'])
  })
})

describe('same salts, different strengths (I1)', () => {
  it('does not store an arbitrary strength under the shared key', () => {
    const result = build([
      brand('20', 'Ramcor H 12.5 mg + 5 mg oral tablet', 'R1'),
      brand('21', 'Ramcor H 12.5 mg + 2.5 mg oral tablet', 'R2'),
    ])
    const names = result.brands.map(b => b.normalizedName)
    expect(names).not.toContain('ramcor h 12.5')
    expect(new Set(names).size).toBe(2)
    expect(result.report.ambiguousKeys).toBe(1)
  })
})

describe('products that agree', () => {
  it('does not flag two forms of the same composition as ambiguous', () => {
    const result = build([
      brand('30', 'Azithral 500 mg oral tablet', 'A1'),
      brand('31', 'Azithral 500 mg film-coated oral tablet', 'A1'),
    ])
    expect(result.report.ambiguousKeys).toBe(0)
    expect(result.brands.map(b => b.normalizedName)).toContain('azithral 500')
  })

  it('does not count an injection as disagreeing with the tablet', () => {
    const result = build([
      brand('40', 'Azithral 500 mg oral tablet', 'A1'),
      brand('41', 'Azithral 500 mg/vial powder for solution for injection', 'A2'),
    ])
    expect(result.report.ambiguousKeys).toBe(0)
  })
})

describe('stored names match what the resolver would produce (I5)', () => {
  it('leaves every normalized name unchanged by normalizeBrandName', () => {
    const { brands } = build([
      brand('50', 'Azithral 500 mg oral tablet', 'A1'),
      brand('51', 'Azithral 500 mg/vial powder for solution for injection', 'A2'),
      brand('52', 'Azithral 500 mg film-coated oral tablet', 'A1'),
      brand('53', 'Seradol 10 mg oral tablet', 'H1'),
      brand('54', 'Seradol 10 mg oral tablet', 'P1'),
      brand('55', 'Ramcor H 12.5 mg + 5 mg oral tablet', 'R1'),
      brand('56', 'Ramcor H 12.5 mg + 2.5 mg oral tablet', 'R2'),
    ])
    for (const b of brands) {
      expect(normalizeBrandName(b.normalizedName).normalized).toBe(b.normalizedName)
    }
    expect(new Set(brands.map(b => b.normalizedName)).size).toBe(brands.length)
  })

  it('is deterministic for ambiguous groups regardless of input order', () => {
    const rows = [
      brand('60', 'Seradol 10 mg oral tablet', 'H1'),
      brand('61', 'Seradol 10 mg oral tablet', 'P1'),
    ]
    expect(build(rows)).toEqual(build([...rows].reverse()))
  })
})

describe('two ingredients that map to one salt (I4)', () => {
  it('sums their strengths instead of keeping the first', () => {
    const { brandSalts } = build([brand('70', 'Ciproxr 1000 mg prolonged-release oral tablet', 'C1')])
    expect(brandSalts).toHaveLength(1)
    expect(brandSalts[0].saltName).toBe('ciprofloxacin')
    expect(brandSalts[0].strengthMg).toBeCloseTo(1000.1, 6)
  })
})

describe('ingredient count cross-check (M3)', () => {
  it('skips a brand whose parsed ingredients differ from the source substance count', () => {
    const { brands, report } = build([brand('80', 'Paracaf 500 mg oral tablet', 'M1')])
    expect(brands).toEqual([])
    expect(report.skipped.ingredientCountMismatch).toBe(1)
  })
})
