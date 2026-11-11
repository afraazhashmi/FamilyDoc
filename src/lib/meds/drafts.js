import { parseFrequency, SLOT_NAMES } from './frequency'

/**
 * Client-side medicine drafts: what a confirmation card shows and what the
 * save request carries. Pure. Trust fields (source, confidence) are never
 * produced here; the server derives them.
 */

const fmt = n => String(Math.round(n * 1000) / 1000)
const clean = v => (typeof v === 'string' ? v.trim() : '')

function base(over) {
  return {
    localId: null, rawName: '', resolution: 'unresolved', brandId: null, entrySource: 'manual',
    badge: 'unresolved', compositionText: '', customComposition: null, verification: null, notes: [],
    doseText: '', frequencyCode: '', foodRelation: '', ...over,
  }
}

const saltText = salts => salts.map(s => (s.strengthMg != null ? `${s.name} ${fmt(s.strengthMg)} mg` : s.name)).join(' + ')

/** 'paracetamol 650 mg + ibuprofen': what a saved or matched medicine contains, for a confirm screen. */
export const describeSalts = salts => saltText(salts ?? [])

function validStrength(mg) {
  if (typeof mg !== 'number' || !(mg > 0) || mg >= 100000) throw new Error('Enter a strength in mg')
}

export function draftFromBrand(suggestion, localId) {
  return base({
    localId, rawName: suggestion.label, resolution: 'brand', brandId: suggestion.id,
    badge: 'brand', compositionText: suggestion.detail ?? '',
  })
}

export function draftFromSalt(suggestion, strengthMg, localId) {
  validStrength(strengthMg)
  const text = `${suggestion.label} ${fmt(strengthMg)} mg`
  return base({
    localId, rawName: text, resolution: 'user_confirmed', badge: 'generic', compositionText: text,
    customComposition: [{ salt_id: suggestion.id, strength_mg: strengthMg, unit: 'mg' }],
  })
}

export function addSaltToDraft(draft, suggestion, strengthMg) {
  if (draft.badge !== 'generic' || !draft.customComposition) throw new Error('Only a generic medicine can take another ingredient')
  validStrength(strengthMg)
  if (draft.customComposition.some(c => c.salt_id === suggestion.id)) throw new Error(`${suggestion.label} is already added`)
  const text = `${draft.compositionText} + ${suggestion.label} ${fmt(strengthMg)} mg`
  return {
    ...draft, rawName: text, compositionText: text,
    customComposition: [...draft.customComposition, { salt_id: suggestion.id, strength_mg: strengthMg, unit: 'mg' }],
  }
}

export function draftUnresolved(text, localId) {
  const name = clean(text)
  if (!name) throw new Error('Enter a medicine name')
  return base({ localId, rawName: name, notes: ['Not identified, so it is left out of the interaction checks.'] })
}

function summarise(scan) {
  const v = scan.verification
  return {
    outcome: v.outcome,
    brandId: v.brand?.id ?? null,
    viaCandidate: v.viaCandidate,
    differences: v.differences,
    excludedSalts: v.excludedSalts,
    printed: scan.printed.composition,
    expiry: scan.printed.expiry ?? null,
  }
}

/** Returns null for an unreadable strip. `choice` only matters for a mismatch. */
export function draftFromScan(scan, { choice = 'database', localId } = {}) {
  const v = scan.verification
  const verification = summarise(scan)

  switch (v.outcome) {
    case 'verified':
    case 'database_only':
      return base({
        localId, rawName: v.brand.name, resolution: 'brand', brandId: v.brand.id, entrySource: 'strip',
        badge: v.outcome, compositionText: saltText(v.brand.salts), verification,
        notes: v.viaCandidate ? [`Matched to the closest brand in the database: ${v.brand.name}.`] : [],
      })

    case 'mismatch':
      if (choice === 'printed') {
        if (v.usableSalts.length === 0 || v.excludedSalts.length > 0) throw new Error('The printed composition cannot be used')
        // The printed side contradicted the catalogue, so it keeps strip-printed trust (counted but flagged unverified).
        return base({
          localId, rawName: scan.printed.brandName ?? saltText(v.usableSalts), resolution: 'strip_printed',
          entrySource: 'strip', badge: 'user_chose_printed', compositionText: saltText(v.usableSalts), verification,
          customComposition: v.usableSalts.map(s => ({ salt_id: s.saltId, strength_mg: s.strengthMg, unit: 'mg' })),
        })
      }
      return base({
        localId, rawName: v.brand.name, resolution: 'user_confirmed', brandId: v.brand.id, entrySource: 'strip',
        badge: 'user_chose_database', compositionText: saltText(v.brand.salts), verification,
      })

    case 'printed_only':
      return base({
        localId, rawName: scan.printed.brandName ?? saltText(v.usableSalts), resolution: 'strip_printed',
        entrySource: 'strip', badge: 'printed_only', compositionText: saltText(v.usableSalts), verification,
        customComposition: v.usableSalts.map(s => ({ salt_id: s.saltId, strength_mg: s.strengthMg, unit: 'mg' })),
        notes: v.excludedSalts.length ? [`Not recognised, so left out of the checks: ${v.excludedSalts.join(', ')}.`] : [],
      })

    default:
      return null
  }
}

export function draftToPayload(draft) {
  const p = { raw_name: draft.rawName, resolution: draft.resolution, entry_source: draft.entrySource }
  if (draft.brandId) p.brand_id = draft.brandId
  if (draft.customComposition) p.custom_composition = draft.customComposition
  if (draft.verification) p.verification = draft.verification
  const dose = clean(draft.doseText)
  if (dose) p.dose_text = dose
  const freq = clean(draft.frequencyCode)
  if (freq) p.frequency_code = freq
  if (draft.foodRelation) p.food_relation = draft.foodRelation
  return p
}

export function describeFrequency(code) {
  const c = clean(code)
  if (!c) return { ok: true, text: '' }
  const f = parseFrequency(c)
  if (!f.parsed) return { ok: false, text: '' }
  if (f.asNeeded) return { ok: true, text: 'as needed' }
  if (f.atBedtime) return { ok: true, text: 'at bedtime' }
  return { ok: true, text: f.slots.join(' + ') }
}

// Prescribers write Latin abbreviations (OD, BD, TDS…); families do not read them. The app stores the
// code (the engine understands it) but only ever shows these words.
export const FREQUENCY_OPTIONS = [
  { value: '', label: 'Choose how often…' },
  { value: 'OD', label: 'Once a day (morning)' },
  { value: 'BD', label: 'Twice a day (morning and night)' },
  { value: 'TDS', label: '3 times a day (morning, afternoon, night)' },
  { value: 'QID', label: '4 times a day' },
  { value: 'HS', label: 'Once at bedtime' },
  { value: 'SOS', label: 'Only when needed' },
  { value: 'custom', label: 'Choose the times of day myself…' },
]

const CODE_WORDS = {
  od: 'Once a day', qd: 'Once a day',
  bd: 'Twice a day', bid: 'Twice a day',
  tds: '3 times a day', tid: '3 times a day',
  qid: '4 times a day', qds: '4 times a day',
  hs: 'At bedtime',
  sos: 'Only when needed', prn: 'Only when needed',
}

const sentenceCase = s => s.charAt(0).toUpperCase() + s.slice(1)

function listWords(items) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** A stored frequency code in words: 'BD' → 'Twice a day', '1-0-0-1' → 'Morning and night'. */
export function frequencyLabel(code) {
  const c = clean(code)
  if (!c) return ''
  const named = CODE_WORDS[c.toLowerCase()]
  if (named) return named
  const f = parseFrequency(c)
  if (f.parsed && f.slots.length > 0) return sentenceCase(listWords(f.slots))
  return c
}

// Dosing text read from a prescription is free text ("1 tab BID"). OD is deliberately left alone:
// on an eye drop it means "right eye", so turning it into "once a day" could be wrong.
const DOSING_ABBREVIATIONS = /\b(qd|bd|bid|tds|tid|qid|qds|hs|sos|prn)\b/gi

/** Free-text dosage with dosing abbreviations in words: '100mg - 1 tab BID' → '100mg - 1 tab twice a day'. */
export function plainDosage(text) {
  const s = clean(text)
  if (!s) return ''
  return s.replace(DOSING_ABBREVIATIONS, (code, _group, offset) => {
    const words = CODE_WORDS[code.toLowerCase()]
    return offset === 0 ? words : words.charAt(0).toLowerCase() + words.slice(1)
  })
}

/** 'Morning' + 'night' ticked → the positional code the engine reads ('1-0-0-1'); nothing ticked → ''. */
export function slotsToCode(slots) {
  const chosen = new Set(slots ?? [])
  if (!SLOT_NAMES.some(s => chosen.has(s))) return ''
  return SLOT_NAMES.map(s => (chosen.has(s) ? 1 : 0)).join('-')
}

/** Which dropdown choice a stored code corresponds to; anything else is the "times of day" choice. */
export function optionForCode(code) {
  const c = clean(code).toUpperCase()
  if (!c) return ''
  return ['OD', 'BD', 'TDS', 'QID', 'HS', 'SOS'].includes(c) ? c : 'custom'
}

/** The times of day a positional code stands for ('1-0-1' → morning, night); named codes give none. */
export function slotsFromCode(code) {
  const c = clean(code)
  if (!/^\d+(-\d+)+$/.test(c.replace(/\s+/g, ''))) return []
  return parseFrequency(c).slots
}

export function describeDifference(d) {
  if (d.kind === 'extra') return `${d.name}: printed on the strip but not in the database record.`
  if (d.kind === 'missing') return `${d.name}: in the database record but not printed on the strip.`
  return `${d.name}: the strip says ${fmt(d.printedMg)} mg, the database says ${fmt(d.dbMg)} mg.`
}

export function cleanDefaults(raw) {
  const out = {}
  if (clean(raw?.start_date)) out.start_date = clean(raw.start_date)
  const days = Number.parseInt(raw?.duration_days, 10)
  if (Number.isInteger(days) && days > 0) out.duration_days = days
  if (clean(raw?.prescribed_by)) out.prescribed_by = clean(raw.prescribed_by)
  return out
}

export function badgeForRow(row) {
  switch (row.resolution_source) {
    case 'unresolved': return 'unresolved'
    case 'strip_printed': return 'printed_only'
    case 'user_confirmed': return row.brand_id ? 'user_chose_database' : 'generic'
    default: return row.verification?.outcome === 'verified' ? 'verified' : 'brand'
  }
}

export function reminderTimesFor(medId, schedule) {
  const times = (schedule?.doses ?? []).filter(d => d.medId === medId).map(d => d.time)
  return [...new Set(times)].sort()
}
