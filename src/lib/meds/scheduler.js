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

// A moved dose must stay this far from the same medicine's other doses, otherwise
// shifting could effectively double a dose.
const MIN_SAME_MED_GAP_MIN = 120

// Safety cap for the move-until-stable loop.
const MAX_PASSES = 25

const DAY_MIN = 24 * 60

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Formats minutes as HH:MM, wrapping past midnight (a 01:00 bedtime is 25*60). */
export function toHHMM(minutes) {
  const wrapped = ((Math.round(minutes) % DAY_MIN) + DAY_MIN) % DAY_MIN
  const h = Math.floor(wrapped / 60)
  const m = wrapped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** Waking window in minutes; a sleep time at or before wake means after midnight. */
function wakingWindow(prefs) {
  const wake = toMinutes(prefs.wake)
  let sleep = toMinutes(prefs.sleep)
  if (sleep <= wake) sleep += DAY_MIN
  return { wake, sleep }
}

/** Anchor time in minutes for each slot name. */
function slotAnchors(prefs) {
  const { meals } = prefs
  const { sleep } = wakingWindow(prefs)
  return {
    morning: toMinutes(meals.breakfast),
    afternoon: toMinutes(meals.lunch),
    evening: toMinutes(meals.dinner),
    // 'night' means bedtime when a separate evening slot already covers dinner.
    night: sleep - 60,
  }
}

function placeDoses(meds, prefs) {
  const anchors = slotAnchors(prefs)
  const doses = []

  for (const m of meds) {
    if (m.asNeeded || !m.slots?.length) continue

    // A three-slot regimen has no separate evening dose, so 'night' sits at dinner —
    // unless the prescription says at-bedtime (HS), which really is bedtime.
    const usesEvening = m.slots.includes('evening')

    for (const slot of m.slots) {
      let minutes = slot === 'night' && !usesEvening && !m.atBedtime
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

/** Builds a lookup of salt-pair → required separation in minutes. */
function separationIndex(rules) {
  const index = new Map()
  for (const r of rules ?? []) {
    if (r.separationHours == null) continue
    index.set(`${r.saltAId}|${r.saltBId}`, {
      minutes: r.separationHours * 60,
      hours: r.separationHours,
      mechanism: r.mechanism,
    })
  }
  return index
}

function lookupSeparation(index, dosesA, dosesB) {
  for (const sa of dosesA.salts) {
    for (const sb of dosesB.salts) {
      const [a, b] = [sa.saltId, sb.saltId].sort()
      const hit = index.get(`${a}|${b}`)
      if (hit) return { ...hit, saltA: sa, saltB: sb }
    }
  }
  return null
}

/**
 * Every pair of doses that still breaks a required gap, grouped per medicine pair
 * and salt pair so one clash does not become many identical conflicts.
 */
function collectConflicts(doses, index) {
  const grouped = new Map()

  for (let i = 0; i < doses.length; i++) {
    for (let j = i + 1; j < doses.length; j++) {
      const a = doses[i]
      const b = doses[j]
      if (a.medId === b.medId) continue

      const rule = lookupSeparation(index, a, b)
      if (!rule || Math.abs(a.minutes - b.minutes) >= rule.minutes) continue

      const names = [a.medication, b.medication]
      const salts = [rule.saltA.name, rule.saltB.name]
      const key = `${[...names].sort().join('|')}#${[...salts].sort().join('|')}`
      const [first, second] = a.minutes <= b.minutes ? [a, b] : [b, a]

      if (!grouped.has(key)) {
        grouped.set(key, {
          medications: names,
          salts,
          requiredHours: rule.hours,
          reason: `${a.medication} and ${b.medication} need ${rule.hours} hours between them, which does not fit within waking hours at their prescribed times.`,
          times: [],
        })
      }
      grouped.get(key).times.push(`${toHHMM(first.minutes)} & ${toHHMM(second.minutes)}`)
    }
  }

  return [...grouped.values()]
}

/**
 * Pushes colliding doses apart, repeating until nothing moves, then reports every
 * gap that is still violated. Food-anchored doses are immovable, and a move is
 * refused if it would leave waking hours or crowd the same medicine's other doses —
 * a conflict is raised instead of silently producing an unsafe schedule.
 */
function applySeparation(doses, rules, prefs) {
  const index = separationIndex(rules)
  if (index.size === 0) return { conflicts: [] }

  const { wake, sleep } = wakingWindow(prefs)

  const fits = (dose, minutes) =>
    minutes >= wake && minutes <= sleep &&
    doses.every(
      other => other === dose || other.medId !== dose.medId ||
        Math.abs(other.minutes - minutes) >= MIN_SAME_MED_GAP_MIN
    )

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    let moved = false

    for (let i = 0; i < doses.length; i++) {
      for (let j = i + 1; j < doses.length; j++) {
        const a = doses[i]
        const b = doses[j]
        if (a.medId === b.medId) continue

        const rule = lookupSeparation(index, a, b)
        if (!rule || Math.abs(a.minutes - b.minutes) >= rule.minutes) continue

        const earlier = a.minutes <= b.minutes ? a : b
        const later = earlier === a ? b : a

        // Prefer pushing the later dose forward; only pull the earlier one back
        // when the later one is anchored to a meal.
        let mover = null
        let target = 0
        let anchor = null
        if (!later.fixed) {
          mover = later
          target = earlier.minutes + rule.minutes
          anchor = earlier
        } else if (!earlier.fixed) {
          mover = earlier
          target = later.minutes - rule.minutes
          anchor = later
        }

        if (!mover || !fits(mover, target)) continue

        mover.minutes = target
        mover.shifted = true
        mover.reason = `Moved ${rule.hours}h from ${anchor.medication} — ${rule.mechanism}`
        moved = true
      }
    }

    if (!moved) break
  }

  return { conflicts: collectConflicts(doses, index) }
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
  const { conflicts } = applySeparation(doses, rules, prefs)

  doses.sort((a, b) => a.minutes - b.minutes)

  return { doses: doses.map(present), asNeeded, conflicts }
}
