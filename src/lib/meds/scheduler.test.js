import { describe, it, expect } from 'vitest'
import { buildSchedule, DEFAULT_PREFS } from './scheduler'

function med(over = {}) {
  return {
    id: 'm1',
    rawName: 'Dolo 650',
    doseText: '1 tablet',
    slots: ['morning', 'night'],
    asNeeded: false,
    foodRelation: null,
    frequencyPerDay: 2,
    salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }],
    ...over,
  }
}

describe('slot placement', () => {
  it('places doses at the anchor time for each slot', () => {
    const { doses } = buildSchedule([med()], [], DEFAULT_PREFS)
    expect(doses.map(d => d.time)).toEqual(['08:00', '20:00'])
  })

  it('emits exactly one dose per slot', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning', 'afternoon', 'night'], frequencyPerDay: 3 })],
      [], DEFAULT_PREFS
    )
    expect(doses).toHaveLength(3)
  })

  it('shifts 30 minutes earlier for before-food', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1, foodRelation: 'before' })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].time).toBe('07:30')
  })

  it('shifts 30 minutes later for after-food', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1, foodRelation: 'after' })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].time).toBe('08:30')
  })

  it('uses the meal time exactly for with-food', () => {
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1, foodRelation: 'with' })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].time).toBe('08:00')
  })

  it('routes as-needed medicines away from the timeline', () => {
    const { doses, asNeeded } = buildSchedule(
      [med({ asNeeded: true, slots: [], frequencyPerDay: 0 })],
      [], DEFAULT_PREFS
    )
    expect(doses).toEqual([])
    expect(asNeeded).toHaveLength(1)
    expect(asNeeded[0].medication).toBe('Dolo 650')
  })

  it('sorts doses chronologically across medicines', () => {
    const meds = [
      med({ id: 'm1', rawName: 'Night Med', slots: ['night'], frequencyPerDay: 1 }),
      med({ id: 'm2', rawName: 'Morning Med', slots: ['morning'], frequencyPerDay: 1 }),
    ]
    const { doses } = buildSchedule(meds, [], DEFAULT_PREFS)
    expect(doses.map(d => d.medication)).toEqual(['Morning Med', 'Night Med'])
  })

  it('carries doseText through unchanged', () => {
    const { doses } = buildSchedule(
      [med({ doseText: '2 tablets', slots: ['morning'], frequencyPerDay: 1 })],
      [], DEFAULT_PREFS
    )
    expect(doses[0].doseText).toBe('2 tablets')
  })

  it('skips medicines with no slots', () => {
    const { doses } = buildSchedule(
      [med({ slots: [], frequencyPerDay: null, asNeeded: false })],
      [], DEFAULT_PREFS
    )
    expect(doses).toEqual([])
  })

  it('honours custom preferences', () => {
    const prefs = {
      wake: '05:00', sleep: '22:00',
      meals: { breakfast: '06:00', lunch: '12:00', dinner: '19:00' },
    }
    const { doses } = buildSchedule(
      [med({ slots: ['morning'], frequencyPerDay: 1 })], [], prefs
    )
    expect(doses[0].time).toBe('06:00')
  })

  it('never alters the prescribed dose count', () => {
    const meds = [
      med({ id: 'm1', slots: ['morning', 'night'], frequencyPerDay: 2 }),
      med({ id: 'm2', rawName: 'Other', slots: ['morning', 'afternoon', 'night'], frequencyPerDay: 3 }),
    ]
    const { doses } = buildSchedule(meds, [], DEFAULT_PREFS)
    for (const m of meds) {
      expect(doses.filter(d => d.medId === m.id)).toHaveLength(m.frequencyPerDay)
    }
  })
})

const thyroxine = { saltId: 's-thyr', name: 'levothyroxine', strengthMg: 0.05, maxDailyMg: 0.3 }
const calcium   = { saltId: 's-cal',  name: 'calcium carbonate', strengthMg: 500, maxDailyMg: 2500 }

const separationRule = {
  saltAId: 's-cal',           // 's-cal' < 's-thyr'
  saltBId: 's-thyr',
  severity: 'moderate',
  mechanism: 'Calcium binds levothyroxine in the gut and reduces its absorption.',
  clinicalAdvice: 'Separate these doses by at least 4 hours.',
  separationHours: 4,
  sourceRef: 'Product labelling',
}

function separationPair(over = {}) {
  return [
    {
      id: 'm1', rawName: 'Thyronorm 50', doseText: '1 tablet',
      slots: ['morning'], asNeeded: false, foodRelation: null,
      frequencyPerDay: 1, salts: [thyroxine], ...over.a,
    },
    {
      id: 'm2', rawName: 'Shelcal 500', doseText: '1 tablet',
      slots: ['morning'], asNeeded: false, foodRelation: null,
      frequencyPerDay: 1, salts: [calcium], ...over.b,
    },
  ]
}

describe('separation rules', () => {
  it('leaves doses alone when no separation rule applies', () => {
    const { doses, conflicts } = buildSchedule(separationPair(), [], DEFAULT_PREFS)
    expect(doses.every(d => d.shifted === false)).toBe(true)
    expect(conflicts).toEqual([])
  })

  it('separates two doses that would otherwise collide', () => {
    const { doses } = buildSchedule(separationPair(), [separationRule], DEFAULT_PREFS)
    const [first, second] = doses.map(d => d.time.split(':').map(Number))
    const gapMinutes = (second[0] * 60 + second[1]) - (first[0] * 60 + first[1])
    expect(gapMinutes).toBeGreaterThanOrEqual(240)
  })

  it('marks the moved dose and explains why', () => {
    const { doses } = buildSchedule(separationPair(), [separationRule], DEFAULT_PREFS)
    const moved = doses.find(d => d.shifted)
    expect(moved).toBeDefined()
    expect(moved.reason).toContain('4')
    expect(moved.reason.toLowerCase()).toContain('levothyroxine')
  })

  it('never moves a food-anchored dose', () => {
    const meds = separationPair({ a: { foodRelation: 'before' } })
    const { doses } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    const thyroxineDose = doses.find(d => d.medId === 'm1')
    expect(thyroxineDose.shifted).toBe(false)
    expect(thyroxineDose.time).toBe('07:30')
  })

  it('raises a conflict when both doses are fixed', () => {
    const meds = separationPair({
      a: { foodRelation: 'before' },
      b: { foodRelation: 'after' },
    })
    const { conflicts } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].requiredHours).toBe(4)
    expect(conflicts[0].medications.sort()).toEqual(['Shelcal 500', 'Thyronorm 50'])
  })

  it('raises a conflict when separation would push past bedtime', () => {
    const meds = separationPair({
      a: { slots: ['night'] },
      b: { slots: ['night'] },
    })
    const { conflicts } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    expect(conflicts).toHaveLength(1)
  })

  it('preserves the prescribed dose count while separating', () => {
    const meds = separationPair({
      a: { slots: ['morning', 'night'], frequencyPerDay: 2 },
    })
    const { doses } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    expect(doses.filter(d => d.medId === 'm1')).toHaveLength(2)
    expect(doses.filter(d => d.medId === 'm2')).toHaveLength(1)
  })

  it('never alters doseText or foodRelation', () => {
    const meds = separationPair()
    const { doses } = buildSchedule(meds, [separationRule], DEFAULT_PREFS)
    for (const d of doses) {
      expect(d.doseText).toBe('1 tablet')
      expect(d.foodRelation).toBeNull()
    }
  })

  it('keeps every dose within waking hours', () => {
    const { doses } = buildSchedule(separationPair(), [separationRule], DEFAULT_PREFS)
    for (const d of doses) {
      expect(d.time >= '07:00').toBe(true)
      expect(d.time <= '23:00').toBe(true)
    }
  })
})
