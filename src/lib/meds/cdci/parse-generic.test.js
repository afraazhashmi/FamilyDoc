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
