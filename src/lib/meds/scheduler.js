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
 * Pushes colliding doses apart. Food-anchored doses are immovable; if neither
 * dose can move, or moving would run past bedtime, a conflict is raised instead
 * of silently producing an unsafe schedule.
 */
function applySeparation(doses, rules, prefs) {
  const index = separationIndex(rules)
  const conflicts = []
  if (index.size === 0) return { conflicts }

  const latest = toMinutes(prefs.sleep)

  for (let i = 0; i < doses.length; i++) {
    for (let j = i + 1; j < doses.length; j++) {
      const a = doses[i]
      const b = doses[j]
      if (a.medId === b.medId) continue

      const rule = lookupSeparation(index, a, b)
      if (!rule) continue

      const gap = Math.abs(a.minutes - b.minutes)
      if (gap >= rule.minutes) continue

      const earlier = a.minutes <= b.minutes ? a : b
      const later = earlier === a ? b : a
      const target = earlier.minutes + rule.minutes

      const movable = !later.fixed ? later : (!earlier.fixed ? earlier : null)

      if (movable === null || target > latest) {
        conflicts.push({
          medications: [a.medication, b.medication],
          salts: [rule.saltA.name, rule.saltB.name],
          requiredHours: rule.hours,
          reason: `${a.medication} and ${b.medication} need ${rule.hours} hours between them, which does not fit within waking hours at their prescribed times.`,
        })
        continue
      }

      if (movable === later) {
        later.minutes = target
      } else {
        // The later dose is fixed, so move the earlier one back behind it.
        const backwards = later.minutes - rule.minutes
        if (backwards < toMinutes(prefs.wake)) {
          conflicts.push({
            medications: [a.medication, b.medication],
            salts: [rule.saltA.name, rule.saltB.name],
            requiredHours: rule.hours,
            reason: `${a.medication} and ${b.medication} need ${rule.hours} hours between them, which does not fit within waking hours at their prescribed times.`,
          })
          continue
        }
        movable.minutes = backwards
      }

      movable.shifted = true
      movable.reason = `Moved ${rule.hours}h from ${
        movable === a ? b.medication : a.medication
      } — ${rule.mechanism}`
    }
  }

  return { conflicts }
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
