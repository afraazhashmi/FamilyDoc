import { describe, it, expect } from 'vitest'
import { checkInteractions } from './interactions'

// Regression tests from the whole-branch review (findings I1, I2, I3).

const paracetamol = { saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }

function med(over = {}) {
  return {
    id: 'm1', rawName: 'Dolo 650', resolutionSource: 'seed', resolutionConfidence: 1,
    frequencyPerDay: 2, salts: [paracetamol], ...over,
  }
}

describe('exposure edge cases', () => {
  it('treats an as-needed medicine as unknown exposure, not zero', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650 SOS', frequencyPerDay: 0 }),
      med({ id: 'm2', rawName: 'Calpol 650', frequencyPerDay: 2 }),
    ]
    const [f] = checkInteractions(meds, [])
    expect(f.details.totalDailyMg).toBeNull()
    expect(f.severity).toBe('moderate')
  })

  it('uses unitsPerDay instead of the dose-slot count when provided', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Dolo 650', frequencyPerDay: 2, unitsPerDay: 4 }),
      med({ id: 'm2', rawName: 'Calpol 650', frequencyPerDay: 2 }),
    ]
    const [f] = checkInteractions(meds, [])
    expect(f.details.totalDailyMg).toBe(3900)
    expect(f.severity).toBe('major')
  })

  it('reports a resolved medicine with no salts as unverified input', () => {
    const meds = [med({ id: 'm1', rawName: 'Broken Row', salts: [] })]
    const unverified = checkInteractions(meds, []).filter(f => f.type === 'unverified_input')
    expect(unverified).toHaveLength(1)
    expect(unverified[0].medications).toEqual(['Broken Row'])
  })
})
