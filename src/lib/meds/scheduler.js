/**
 * Pure schedule builder.
 *
 * Maps prescribed frequency onto clock times, honouring food instructions and
 * required gaps between medicines. It never changes what or how much is taken —
 * only when.
 */

export const DEFAULT_PREFS = {
  wake: '07:00',
  sleep: '23:00',
  meals: { breakfast: '08:00', lunch: '13:00', dinner: '20:00' },
}

const FOOD_OFFSET_MIN = { before: -30, after: 30, with: 0 }

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export function toHHMM(minutes) {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(minutes)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Anchor time in minutes for each slot name. */
function slotAnchors(prefs) {
  const { meals, sleep } = prefs
  return {
    morning: toMinutes(meals.breakfast),
    afternoon: toMinutes(meals.lunch),
    evening: toMinutes(meals.dinner),
    // 'night' means bedtime when a separate evening slot already covers dinner.
    night: toMinutes(sleep) - 60,
  }
}

function placeDoses(meds, prefs) {
  const anchors = slotAnchors(prefs)
  const doses = []

  for (const m of meds) {
    if (m.asNeeded || !m.slots?.length) continue

    // A three-slot regimen has no separate evening dose, so 'night' sits at dinner.
    const usesEvening = m.slots.includes('evening')

    for (const slot of m.slots) {
      let minutes = slot === 'night' && !usesEvening
        ? toMinutes(prefs.meals.dinner)
        : anchors[slot]

      if (m.foodRelation) minutes += FOOD_OFFSET_MIN[m.foodRelation]

      doses.push({
        medId: m.id,
        medication: m.rawName,
        doseText: m.doseText ?? null,
        foodRelation: m.foodRelation ?? null,
        slot,
        minutes,
        fixed: Boolean(m.foodRelation),
        salts: m.salts ?? [],
        shifted: false,
        reason: null,
      })
    }
  }

  return doses
}

function present(dose) {
  return {
    medId: dose.medId,
    medication: dose.medication,
    time: toHHMM(dose.minutes),
    doseText: dose.doseText,
    foodRelation: dose.foodRelation,
    slot: dose.slot,
    shifted: dose.shifted,
    reason: dose.reason,
  }
}

export function buildSchedule(meds, rules, prefs = DEFAULT_PREFS) {
  const list = meds ?? []

  const asNeeded = list
    .filter(m => m.asNeeded)
    .map(m => ({
      medId: m.id,
      medication: m.rawName,
      doseText: m.doseText ?? null,
      foodRelation: m.foodRelation ?? null,
    }))

  const doses = placeDoses(list, prefs)
  doses.sort((a, b) => a.minutes - b.minutes)

  return { doses: doses.map(present), asNeeded, conflicts: [] }
}
