import { describe, it, expect } from 'vitest'
import { buildSchedule, DEFAULT_PREFS } from './scheduler'

// Regression tests from the whole-branch review (findings C1, C2, I4, I5, I6).

const thyroxine = { saltId: 's-thyr', name: 'levothyroxine', strengthMg: 0.05, maxDailyMg: 0.3 }
const calcium = { saltId: 's-cal', name: 'calcium carbonate', strengthMg: 500, maxDailyMg: 2500 }
const cipro = { saltId: 's-cip', name: 'ciprofloxacin', strengthMg: 500, maxDailyMg: 1500 }

const calThyRule = {
  saltAId: 's-cal', saltBId: 's-thyr', severity: 'moderate',
  mechanism: 'Calcium binds levothyroxine in the gut.', clinicalAdvice: 'Separate by 4 hours.',
  separationHours: 4, sourceRef: 'Product labelling',
}
const calCipRule = {
  saltAId: 's-cal', saltBId: 's-cip', severity: 'moderate',
  mechanism: 'Calcium chelates fluoroquinolones.', clinicalAdvice: 'Separate by 2 hours.',
  separationHours: 2, sourceRef: 'Product labelling',
}

function m(id, rawName, salts, slots, over = {}) {
  return {
    id, rawName, doseText: '1 tablet', slots, asNeeded: false, foodRelation: null,
    frequencyPerDay: slots.length, salts: [salts], ...over,
  }
}

function mins(t) {
  const [h, mm] = t.split(':').map(Number)
  return h * 60 + mm
}

describe('separation invariants', () => {
  it('never returns a violated gap without reporting a conflict (chained rules)', () => {
    const meds = [
      m('c', 'Cifran', cipro, ['morning', 'afternoon', 'night']),
      m('s', 'Shelcal', calcium, ['morning']),
      m('t', 'Thyronorm', thyroxine, ['morning']),
    ]
    const { doses, conflicts } = buildSchedule(meds, [calCipRule, calThyRule], DEFAULT_PREFS)
    const need = { 'c|s': 120, 's|c': 120, 's|t': 240, 't|s': 240 }
    let violated = false
    for (const a of doses) {
      for (const b of doses) {
        const required = need[`${a.medId}|${b.medId}`]
        if (required && Math.abs(mins(a.time) - mins(b.time)) < required) violated = true
      }
    }
    if (violated) expect(conflicts.length).toBeGreaterThan(0)
    // This scenario is solvable, so it must in fact be solved.
    expect(violated).toBe(false)
  })

  it('keeps doses of the same medicine at least two hours apart', () => {
    const meds = [
      m('t', 'Thyronorm', thyroxine, ['morning']),
      m('s', 'Shelcal', calcium, ['morning', 'afternoon', 'night']),
    ]
    const { doses } = buildSchedule(meds, [calThyRule], DEFAULT_PREFS)
    const own = doses.filter(d => d.medId === 's').map(d => mins(d.time)).sort((x, y) => x - y)
    for (let i = 1; i < own.length; i++) {
      expect(own[i] - own[i - 1]).toBeGreaterThanOrEqual(120)
    }
  })

  it('reports a conflict when the only separating move would crowd the same medicine', () => {
    const meds = [
      m('t', 'Thyronorm', thyroxine, ['morning']),
      m('s', 'Shelcal', calcium, ['morning', 'afternoon', 'night']),
    ]
    const { conflicts } = buildSchedule(meds, [calThyRule], DEFAULT_PREFS)
    expect(conflicts).toHaveLength(1)
  })

  it('collapses repeated clashes of one medicine pair into one conflict with times', () => {
    const meds = [
      m('c', 'Cifran', cipro, ['morning', 'night'], { foodRelation: 'after' }),
      m('s', 'Shelcal', calcium, ['morning', 'night'], { foodRelation: 'after' }),
    ]
    const { conflicts } = buildSchedule(meds, [calCipRule], DEFAULT_PREFS)
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0].times).toHaveLength(2)
  })
})

describe('timing edge cases', () => {
  it('schedules an at-bedtime dose at bedtime, not dinner', () => {
    const meds = [m('a', 'Alprax', thyroxine, ['night'], { atBedtime: true })]
    const { doses } = buildSchedule(meds, [], DEFAULT_PREFS)
    expect(doses[0].time).toBe('22:00')
  })

  it('handles a sleep time after midnight without false conflicts', () => {
    const prefs = {
      wake: '09:00', sleep: '01:00',
      meals: { breakfast: '09:30', lunch: '14:00', dinner: '21:00' },
    }
    const meds = [
      m('t', 'Thyronorm', thyroxine, ['morning']),
      m('s', 'Shelcal', calcium, ['morning']),
    ]
    const { doses, conflicts } = buildSchedule(meds, [calThyRule], prefs)
    expect(conflicts).toEqual([])
    expect(doses.find(d => d.medId === 's').time).toBe('13:30')
  })
})
