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
