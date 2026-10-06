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

const warfarin  = { saltId: 's-warf', name: 'warfarin',  maxDailyMg: 10 }
const ibuprofen2 = { saltId: 's-ibu', name: 'ibuprofen', maxDailyMg: 2400 }

const warfarinNsaidRule = {
  saltAId: 's-ibu',            // 's-ibu' < 's-warf'
  saltBId: 's-warf',
  severity: 'major',
  mechanism: 'NSAIDs increase bleeding risk with anticoagulants.',
  clinicalAdvice: 'Bleeding risk is raised. Discuss with your doctor.',
  separationHours: null,
  sourceRef: 'ONC High Priority',
}

function pairMeds() {
  return [
    {
      id: 'm1', rawName: 'Warf 5', resolutionSource: 'seed', resolutionConfidence: 1,
      frequencyPerDay: 1, salts: [{ ...warfarin, strengthMg: 5 }],
    },
    {
      id: 'm2', rawName: 'Brufen 400', resolutionSource: 'seed', resolutionConfidence: 1,
      frequencyPerDay: 2, salts: [{ ...ibuprofen2, strengthMg: 400 }],
    },
  ]
}

describe('pairwise interaction rules', () => {
  it('matches a rule regardless of medicine order', () => {
    const forward = checkInteractions(pairMeds(), [warfarinNsaidRule])
    const reverse = checkInteractions(pairMeds().reverse(), [warfarinNsaidRule])
    expect(forward).toHaveLength(1)
    expect(reverse).toHaveLength(1)
    expect(forward[0].type).toBe('interaction')
    expect(forward[0].severity).toBe('major')
  })

  it('carries mechanism, advice and source from the rule', () => {
    const [f] = checkInteractions(pairMeds(), [warfarinNsaidRule])
    expect(f.mechanism).toBe(warfarinNsaidRule.mechanism)
    expect(f.advice).toBe(warfarinNsaidRule.clinicalAdvice)
    expect(f.sourceRef).toBe('ONC High Priority')
    expect(f.salts.sort()).toEqual(['ibuprofen', 'warfarin'])
  })

  it('emits nothing when no rule matches', () => {
    expect(checkInteractions(pairMeds(), [])).toEqual([])
  })

  it('does not flag two interacting salts inside one FDC', () => {
    const single = [{
      id: 'm1', rawName: 'Some Combo', resolutionSource: 'seed', resolutionConfidence: 1,
      frequencyPerDay: 1,
      salts: [{ ...warfarin, strengthMg: 5 }, { ...ibuprofen2, strengthMg: 400 }],
    }]
    expect(checkInteractions(single, [warfarinNsaidRule])).toEqual([])
  })

  it('propagates the lowest input confidence into the finding', () => {
    const meds = pairMeds()
    meds[1].resolutionSource = 'llm'
    meds[1].resolutionConfidence = 0.5
    const [f] = checkInteractions(meds, [warfarinNsaidRule])
      .filter(x => x.type === 'interaction')
    expect(f.confidence).toBe(0.5)
  })

  it('reports unresolved and llm-resolved medicines as unverified input', () => {
    const meds = [
      ...pairMeds(),
      {
        id: 'm3', rawName: 'Squiggle', resolutionSource: 'unresolved',
        resolutionConfidence: 0, frequencyPerDay: 1, salts: [],
      },
    ]
    const unverified = checkInteractions(meds, [])
      .filter(f => f.type === 'unverified_input')
    expect(unverified).toHaveLength(1)
    expect(unverified[0].severity).toBe('info')
    expect(unverified[0].medications).toEqual(['Squiggle'])
  })

  it('emits no unverified finding when every medicine is seed-resolved', () => {
    const unverified = checkInteractions(pairMeds(), [])
      .filter(f => f.type === 'unverified_input')
    expect(unverified).toEqual([])
  })

  it('sorts duplicates first, then by severity, with info last', () => {
    const meds = [
      ...pairMeds(),
      {
        id: 'm3', rawName: 'Dolo 650', resolutionSource: 'seed', resolutionConfidence: 1,
        frequencyPerDay: 2,
        salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
      },
      {
        id: 'm4', rawName: 'Calpol 650', resolutionSource: 'seed', resolutionConfidence: 1,
        frequencyPerDay: 2,
        salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
      },
      {
        id: 'm5', rawName: 'Mystery', resolutionSource: 'unresolved',
        resolutionConfidence: 0, frequencyPerDay: 1, salts: [],
      },
    ]
    const types = checkInteractions(meds, [warfarinNsaidRule]).map(f => f.type)
    expect(types[0]).toBe('duplicate_salt')
    expect(types[types.length - 1]).toBe('unverified_input')
  })
})
