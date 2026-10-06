import { describe, it, expect } from 'vitest'
import { isActive, toEngineMed, toEngineRule } from './engine-input'
import { checkInteractions } from './interactions'

const row = over => ({
  id: 'm1', raw_name: 'Dolo 650', resolution_source: 'cdci', resolution_confidence: '0.95',
  frequency_code: '1-0-1', frequency_per_day: 2, food_relation: 'after', dose_text: '1 tablet',
  status: 'active', end_date: null, ...over,
})
const para = [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }]

describe('isActive', () => {
  it('counts an active row with no end date', () => {
    expect(isActive(row(), '2026-10-07')).toBe(true)
  })
  it('counts a course that ends today and drops one that ended yesterday', () => {
    expect(isActive(row({ end_date: '2026-10-07' }), '2026-10-07')).toBe(true)
    expect(isActive(row({ end_date: '2026-10-06' }), '2026-10-07')).toBe(false)
  })
  it('does not count a course that has not started yet', () => {
    expect(isActive(row({ start_date: '2026-10-08' }), '2026-10-07')).toBe(false)
    expect(isActive(row({ start_date: '2026-10-07' }), '2026-10-07')).toBe(true)
    expect(isActive(row({ start_date: '2026-09-01' }), '2026-10-07')).toBe(true)
  })
  it('never counts pending, stopped or completed rows', () => {
    for (const status of ['pending', 'stopped', 'completed']) {
      expect(isActive(row({ status }), '2026-10-07')).toBe(false)
    }
  })
})

describe('toEngineMed', () => {
  it('maps a row and its salts into the engine shape', () => {
    const m = toEngineMed(row(), para)
    expect(m).toMatchObject({
      id: 'm1', rawName: 'Dolo 650', resolutionSource: 'cdci', resolutionConfidence: 0.95,
      frequencyPerDay: 2, unitsPerDay: 2, asNeeded: false,
      slots: ['morning', 'night'], atBedtime: false, foodRelation: 'after', doseText: '1 tablet',
    })
    expect(m.salts).toEqual(para)
  })

  it('uses positional counts for units per day', () => {
    const m = toEngineMed(row({ frequency_code: '2-0-2', frequency_per_day: 2 }), para)
    expect(m.unitsPerDay).toBe(4)
  })

  it('leaves exposure unknown when the frequency is missing', () => {
    const m = toEngineMed(row({ frequency_code: null, frequency_per_day: null }), para)
    expect(m.unitsPerDay).toBeNull()
    expect(m.frequencyPerDay).toBeNull()
    expect(m.slots).toEqual([])
  })

  it('marks SOS as as-needed with no slots', () => {
    const m = toEngineMed(row({ frequency_code: 'SOS', frequency_per_day: 0 }), para)
    expect(m.asNeeded).toBe(true)
    expect(m.slots).toEqual([])
  })

  it('drops salts from an unresolved row so it cannot enter a check', () => {
    const m = toEngineMed(row({ resolution_source: 'unresolved', resolution_confidence: 0 }), para)
    expect(m.salts).toEqual([])
  })
})

describe('toEngineRule', () => {
  it('maps snake_case rule columns to the engine shape', () => {
    expect(toEngineRule({
      salt_a_id: 'a', salt_b_id: 'b', severity: 'major', mechanism: 'm',
      clinical_advice: 'adv', separation_hours: '4', source_ref: 'ref',
    })).toEqual({
      saltAId: 'a', saltBId: 'b', severity: 'major', mechanism: 'm',
      clinicalAdvice: 'adv', separationHours: 4, sourceRef: 'ref',
    })
  })
  it('keeps a missing separation as null', () => {
    expect(toEngineRule({ salt_a_id: 'a', salt_b_id: 'b', severity: 'minor', mechanism: 'm',
      clinical_advice: 'c', separation_hours: null, source_ref: 'r' }).separationHours).toBeNull()
  })
})

describe('unverified-input wording names each cause correctly', () => {
  const med = (over) => toEngineMed(row(over), para)
  const text = meds => checkInteractions(meds, []).find(f => f.type === 'unverified_input').mechanism

  it('does not claim a strip-printed medicine was left out of the checks', () => {
    const t = text([med({ resolution_source: 'strip_printed', resolution_confidence: 0.7 })])
    expect(t).toMatch(/not been verified/i)
    expect(t).not.toMatch(/left out/i)
  })

  it('says unresolved ones were left out, and says so alongside a strip-printed one', () => {
    const unresolved = med({ id: 'm2', raw_name: 'squiggle', resolution_source: 'unresolved', resolution_confidence: 0 })
    const printedOnly = med({ resolution_source: 'strip_printed', resolution_confidence: 0.7 })
    expect(text([unresolved])).toMatch(/left out/i)
    const both = text([unresolved, printedOnly])
    expect(both).toMatch(/left out/i)
    expect(both).toMatch(/not been verified/i)
  })
})

describe('strip-printed rows are reported as unverified', () => {
  it('adds an unverified_input finding for a strip_printed medicine', () => {
    const m = toEngineMed(row({ resolution_source: 'strip_printed', resolution_confidence: 0.7 }), para)
    const findings = checkInteractions([m], [])
    const unverified = findings.filter(f => f.type === 'unverified_input')
    expect(unverified).toHaveLength(1)
    expect(unverified[0].medications).toEqual(['Dolo 650'])
  })
})
