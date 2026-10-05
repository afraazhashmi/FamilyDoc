import { describe, it, expect } from 'vitest'
import { checkInteractions } from './interactions'

const paracetamol = { saltId: 's-para', name: 'paracetamol', maxDailyMg: 3000 }
const ibuprofen   = { saltId: 's-ibu',  name: 'ibuprofen',   maxDailyMg: 2400 }

function med(over = {}) {
  return {
    id: 'm1',
    rawName: 'Dolo 650',
    resolutionSource: 'seed',
    resolutionConfidence: 1,
    frequencyPerDay: 2,
    salts: [{ ...paracetamol, strengthMg: 650 }],
    ...over,
  }
}

describe('duplicate salt detection', () => {
  it('finds nothing for a single medicine', () => {
    expect(checkInteractions([med()], [])).toEqual([])
  })

  it('finds nothing when salts are distinct', () => {
    const meds = [
      med(),
      med({ id: 'm2', rawName: 'Brufen 400', salts: [{ ...ibuprofen, strengthMg: 400 }] }),
    ]
    expect(checkInteractions(meds, [])).toEqual([])
  })

  it('detects the same salt delivered by two brands', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650', frequencyPerDay: 2 }),
      med({
        id: 'm2', rawName: 'Combiflam', frequencyPerDay: 2,
        salts: [{ ...ibuprofen, strengthMg: 400 }, { ...paracetamol, strengthMg: 325 }],
      }),
    ]
    const findings = checkInteractions(meds, [])
    expect(findings).toHaveLength(1)
    expect(findings[0].type).toBe('duplicate_salt')
    expect(findings[0].salts).toEqual(['paracetamol'])
    expect(findings[0].medications).toEqual(['Dolo 650', 'Combiflam'])
  })

  it('sums daily exposure across brands', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650', frequencyPerDay: 2 }),      // 1300
      med({
        id: 'm2', rawName: 'Combiflam', frequencyPerDay: 2,            //  650
        salts: [{ ...paracetamol, strengthMg: 325 }],
      }),
    ]
    const [finding] = checkInteractions(meds, [])
    expect(finding.details.totalDailyMg).toBe(1950)
    expect(finding.details.maxDailyMg).toBe(3000)
    expect(finding.severity).toBe('moderate')
  })

  it('escalates to major when the daily ceiling is exceeded', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650', frequencyPerDay: 4 }),      // 2600
      med({ id: 'm2', rawName: 'Calpol 650', frequencyPerDay: 2 }),    // 1300
    ]
    const [finding] = checkInteractions(meds, [])
    expect(finding.details.totalDailyMg).toBe(3900)
    expect(finding.severity).toBe('major')
  })

  it('stays moderate when exposure cannot be computed', () => {
    const meds = [
      med({ id: 'm1', frequencyPerDay: null }),
      med({ id: 'm2', rawName: 'Calpol 650' }),
    ]
    const [finding] = checkInteractions(meds, [])
    expect(finding.details.totalDailyMg).toBeNull()
    expect(finding.severity).toBe('moderate')
  })

  it('excludes unresolved medicines from duplicate checks', () => {
    const meds = [
      med(),
      med({
        id: 'm2', rawName: 'Scribble', resolutionSource: 'unresolved',
        resolutionConfidence: 0, salts: [],
      }),
    ]
    const duplicates = checkInteractions(meds, []).filter(f => f.type === 'duplicate_salt')
    expect(duplicates).toEqual([])
  })

  it('does not flag a single FDC containing two different salts', () => {
    const meds = [med({
      rawName: 'Combiflam',
      salts: [{ ...ibuprofen, strengthMg: 400 }, { ...paracetamol, strengthMg: 325 }],
    })]
    expect(checkInteractions(meds, [])).toEqual([])
  })
})
