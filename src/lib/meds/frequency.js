/**
 * Parses prescription frequency notation into a slot plan.
 *
 * Indian prescriptions use positional notation ('1-0-1') alongside Latin
 * abbreviations (BD, TDS). Three-part positional notation is
 * morning-afternoon-night; four-part adds an evening slot.
 */

export const SLOT_NAMES = ['morning', 'afternoon', 'evening', 'night']

// Conventional slot assignment by dose count.
const SLOTS_BY_COUNT = {
  1: ['morning'],
  2: ['morning', 'night'],
  3: ['morning', 'afternoon', 'night'],
  4: ['morning', 'afternoon', 'evening', 'night'],
}

const POSITIONAL_SLOTS = {
  3: ['morning', 'afternoon', 'night'],
  4: ['morning', 'afternoon', 'evening', 'night'],
}

const ABBREVIATIONS = {
  od: 1, qd: 1, 'once daily': 1, 'once a day': 1,
  bd: 2, bid: 2, 'twice daily': 2, 'twice a day': 2,
  tds: 3, tid: 3, 'thrice daily': 3, 'three times a day': 3, 'three times daily': 3,
  qid: 4, qds: 4, 'four times a day': 4, 'four times daily': 4,
}

const AS_NEEDED = new Set(['sos', 'prn', 'as needed', 'when required'])

function unparsed(code) {
  return { code, perDay: null, unitsPerDay: null, slots: [], asNeeded: false, atBedtime: false, parsed: false }
}

export function parseFrequency(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return unparsed(raw ?? null)

  const code = raw.trim()
  const key = code.toLowerCase().replace(/\s+/g, ' ')

  if (AS_NEEDED.has(key)) {
    return { code, perDay: 0, unitsPerDay: 0, slots: [], asNeeded: true, atBedtime: false, parsed: true }
  }

  if (key === 'hs' || key === 'at bedtime') {
    return { code, perDay: 1, unitsPerDay: 1, slots: ['night'], asNeeded: false, atBedtime: true, parsed: true }
  }

  if (key in ABBREVIATIONS) {
    const perDay = ABBREVIATIONS[key]
    return {
      code, perDay, unitsPerDay: perDay, slots: SLOTS_BY_COUNT[perDay],
      asNeeded: false, atBedtime: false, parsed: true,
    }
  }

  // Positional: '1-0-1', '1 - 0 - 1', '1-1-1-1'
  const positional = key.replace(/\s+/g, '')
  if (/^\d+(-\d+)+$/.test(positional)) {
    const parts = positional.split('-').map(Number)
    // '99-0-0' is a typo or a misread, not a dose pattern; it would feed 99 units a day into exposure maths.
    if (parts.some(n => n > 10)) return unparsed(code)
    const layout = POSITIONAL_SLOTS[parts.length]
    if (!layout) return unparsed(code)

    const slots = []
    parts.forEach((count, i) => {
      // A count above 1 in one position still means one dose at that time of day.
      if (count > 0) slots.push(layout[i])
    })
    if (slots.length === 0) return unparsed(code)

    // '2-0-2' is two dose times but four units a day; exposure maths needs the latter.
    const unitsPerDay = parts.reduce((sum, count) => sum + count, 0)

    return { code, perDay: slots.length, unitsPerDay, slots, asNeeded: false, atBedtime: false, parsed: true }
  }

  return unparsed(code)
}
