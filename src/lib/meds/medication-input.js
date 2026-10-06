import { parseFrequency } from './frequency'

/**
 * Validation and shaping of medication data coming from the browser. Pure.
 * Trust fields (resolution source, confidence) are derived here from what the
 * database says about the brand, never copied from the request.
 */

const FOOD = new Set(['before', 'after', 'with'])
const ENTRY_SOURCES = new Set(['strip', 'manual'])
const RESOLUTIONS = new Set(['brand', 'strip_printed', 'user_confirmed', 'unresolved'])
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = v => typeof v === 'string' && UUID.test(v)

const STRIP_CAP = 0.95
const PRINTED_ONLY_CONFIDENCE = 0.7

export function openRowKey(row) {
  return row.brand_id ?? `raw:${String(row.raw_name ?? '').toLowerCase()}`
}

const blank = v => v === undefined || v === null || v === ''

export function mergeDefaults(input, defaults) {
  const merged = { ...input }
  for (const key of ['start_date', 'duration_days', 'prescribed_by']) {
    if (blank(merged[key]) && !blank(defaults?.[key])) merged[key] = defaults[key]
  }
  return merged
}

function checkFrequency(code) {
  if (blank(code)) return { ok: true, code: null, perDay: null }
  const f = parseFrequency(code)
  return f.parsed ? { ok: true, code: f.code, perDay: f.perDay } : { ok: false }
}

function checkReminders(times, enabled) {
  const list = blank(times) ? null : times
  if (list !== null && (!Array.isArray(list) || !list.every(t => typeof t === 'string' && HHMM.test(t)))) {
    return { ok: false, error: 'Invalid reminder times' }
  }
  if (enabled === true && (!list || list.length === 0)) {
    return { ok: false, error: 'Reminders need at least one time' }
  }
  return { ok: true, times: list, enabled: enabled === true }
}

function checkComposition(comp) {
  if (!Array.isArray(comp) || comp.length === 0 || comp.length > 10) return false
  const ok = comp.every(c =>
    c && typeof c.salt_id === 'string' && c.salt_id &&
    (c.strength_mg === null || (typeof c.strength_mg === 'number' && c.strength_mg > 0 && c.strength_mg < 100000)) &&
    typeof c.unit === 'string' && c.unit && c.unit.length <= 20)
  // A repeated salt would be summed twice in the daily-exposure maths.
  return ok && new Set(comp.map(c => c.salt_id)).size === comp.length
}

/** Only the fields we know, so nothing else a client sent is stored. */
const cleanComposition = comp => comp.map(c => ({ salt_id: c.salt_id, strength_mg: c.strength_mg, unit: c.unit }))

const OUTCOMES = new Set(['verified', 'mismatch', 'printed_only', 'database_only'])
const DIFF_KINDS = new Set(['extra', 'missing', 'strength'])
const text = (v, max) => (typeof v === 'string' && v ? v.slice(0, max) : null)
const numOrNull = v => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/**
 * The scan record kept with a strip entry. Only strip entries may carry one, only whitelisted
 * fields survive, its size is capped, and its outcome must agree with how the row was resolved:
 * a client cannot attach a "verified" record to a manual entry to earn the "Matches database" badge.
 */
function cleanVerification(v, { entrySource, resolution, brandId }) {
  if (entrySource !== 'strip' || v == null) return { ok: true, value: null }
  if (typeof v !== 'object' || !OUTCOMES.has(v.outcome)) return { ok: false }

  const differences = Array.isArray(v.differences) ? v.differences : []
  const excluded = Array.isArray(v.excludedSalts) ? v.excludedSalts : []
  const printed = Array.isArray(v.printed) ? v.printed : []
  if (differences.length > 10 || excluded.length > 10 || printed.length > 12) return { ok: false }

  const recorded = v.brandId ?? null
  if (recorded !== null && !isUuid(recorded)) return { ok: false }

  const matchesBrand = Boolean(brandId) && recorded === brandId
  const consistent =
    (v.outcome === 'verified' || v.outcome === 'database_only') ? resolution === 'brand' && matchesBrand
    : v.outcome === 'printed_only' ? resolution === 'strip_printed' && !brandId
    : (resolution === 'user_confirmed' && matchesBrand) || (resolution === 'strip_printed' && !brandId)
  if (!consistent) return { ok: false }

  return {
    ok: true,
    value: {
      outcome: v.outcome,
      brandId: recorded,
      viaCandidate: v.viaCandidate === true,
      differences: differences
        .filter(d => d && text(d.name, 80) && DIFF_KINDS.has(d.kind))
        .map(d => ({ name: text(d.name, 80), kind: d.kind, printedMg: numOrNull(d.printedMg), dbMg: numOrNull(d.dbMg) })),
      excludedSalts: excluded.map(s => text(s, 80)).filter(Boolean),
      printed: printed
        .filter(c => c && text(c.salt, 80))
        .map(c => ({ salt: text(c.salt, 80), strength: numOrNull(c.strength), unit: text(c.unit, 20) })),
      expiry: text(v.expiry, 40),
    },
  }
}

export function validateMedication(input, brand) {
  const name = String(input?.raw_name ?? '').trim()
  if (!name || name.length > 200) return { ok: false, error: 'Medicine name is required' }
  if (!ENTRY_SOURCES.has(input.entry_source)) return { ok: false, error: 'Invalid entry source' }
  if (!RESOLUTIONS.has(input.resolution)) return { ok: false, error: 'Invalid resolution' }

  const freq = checkFrequency(input.frequency_code)
  if (!freq.ok) return { ok: false, error: 'Unrecognised frequency' }

  if (!blank(input.food_relation) && !FOOD.has(input.food_relation)) {
    return { ok: false, error: 'Invalid food relation' }
  }
  if (!blank(input.duration_days) &&
      !(Number.isInteger(input.duration_days) && input.duration_days >= 1 && input.duration_days <= 3650)) {
    return { ok: false, error: 'Invalid duration' }
  }
  if (!blank(input.start_date) && !ISO_DATE.test(input.start_date)) {
    return { ok: false, error: 'Invalid start date' }
  }
  if (!blank(input.dose_text) && String(input.dose_text).length > 100) {
    return { ok: false, error: 'Dose text is too long' }
  }
  const reminders = checkReminders(input.reminder_times, input.reminders_enabled)
  if (!reminders.ok) return reminders

  // Trust is derived, never copied from the request.
  let source
  let confidence
  let brandId = null
  let composition = null

  switch (input.resolution) {
    case 'brand':
      if (!brand) return { ok: false, error: 'Unknown brand' }
      brandId = brand.id
      source = brand.source
      confidence = Number(brand.confidence)
      if (input.entry_source === 'strip') confidence = Math.min(confidence, STRIP_CAP)
      break
    case 'strip_printed':
      if (!checkComposition(input.custom_composition)) return { ok: false, error: 'A printed composition is required' }
      composition = cleanComposition(input.custom_composition)
      source = 'strip_printed'
      confidence = PRINTED_ONLY_CONFIDENCE
      break
    case 'user_confirmed':
      if (brand) brandId = brand.id
      else if (!checkComposition(input.custom_composition)) return { ok: false, error: 'A composition is required' }
      if (!brand) composition = cleanComposition(input.custom_composition)
      source = 'user_confirmed'
      // Choosing the database's version of a mismatch is only as trustworthy as that brand record;
      // a typed generic salt was picked by the user from our own salt list.
      confidence = brand ? Math.min(Number(brand.confidence), STRIP_CAP) : 1
      break
    case 'unresolved':
      if (input.brand_id || input.custom_composition) {
        return { ok: false, error: 'An unresolved medicine cannot carry a brand or composition' }
      }
      source = 'unresolved'
      confidence = 0
      break
  }

  const verification = cleanVerification(input.verification, {
    entrySource: input.entry_source, resolution: input.resolution, brandId,
  })
  if (!verification.ok) return { ok: false, error: 'Invalid verification' }

  const row = {
    raw_name: name,
    brand_id: brandId,
    resolution_source: source,
    resolution_confidence: confidence,
    dose_text: blank(input.dose_text) ? null : String(input.dose_text),
    frequency_code: freq.code,
    frequency_per_day: freq.perDay,
    food_relation: blank(input.food_relation) ? null : input.food_relation,
    duration_days: blank(input.duration_days) ? null : input.duration_days,
    prescribed_by: blank(input.prescribed_by) ? null : String(input.prescribed_by).slice(0, 120),
    status: 'active',
    entry_source: input.entry_source,
    verification: verification.value,
    custom_composition: composition,
    reminder_times: reminders.times,
    reminders_enabled: reminders.enabled,
  }
  if (!blank(input.start_date)) row.start_date = input.start_date
  return { ok: true, row }
}

const EDITABLE = ['dose_text', 'frequency_code', 'food_relation', 'start_date', 'duration_days', 'prescribed_by', 'reminder_times', 'reminders_enabled']

export function buildPatch(body) {
  const action = body?.action
  if (!['confirm', 'stop', 'edit'].includes(action)) return { ok: false, error: 'Unknown action' }
  if (action === 'stop') return { ok: true, patch: { status: 'stopped' } }

  const patch = {}
  for (const key of EDITABLE) if (body[key] !== undefined) patch[key] = body[key]

  if ('frequency_code' in patch) {
    const f = checkFrequency(patch.frequency_code)
    if (!f.ok) return { ok: false, error: 'Unrecognised frequency' }
    patch.frequency_code = f.code
    patch.frequency_per_day = f.perDay
  }
  if ('food_relation' in patch && !blank(patch.food_relation) && !FOOD.has(patch.food_relation)) {
    return { ok: false, error: 'Invalid food relation' }
  }
  if ('duration_days' in patch && !blank(patch.duration_days) &&
      !(Number.isInteger(patch.duration_days) && patch.duration_days >= 1 && patch.duration_days <= 3650)) {
    return { ok: false, error: 'Invalid duration' }
  }
  // The start date is required, so it can be changed but not cleared.
  if ('start_date' in patch && (blank(patch.start_date) || !ISO_DATE.test(patch.start_date))) {
    return { ok: false, error: 'Invalid start date' }
  }
  if ('reminder_times' in patch || 'reminders_enabled' in patch) {
    const r = checkReminders(patch.reminder_times, patch.reminders_enabled)
    if (!r.ok) return r
    // Clearing every time also switches reminders off, so none is left on with nothing to fire.
    if (Array.isArray(patch.reminder_times) && patch.reminder_times.length === 0 && patch.reminders_enabled === undefined) {
      patch.reminders_enabled = false
    }
  }

  if (action === 'confirm') patch.status = 'active'
  if (Object.keys(patch).length === 0) return { ok: false, error: 'Nothing to change' }
  // Confirming must only ever promote a pending suggestion, never revive a stopped medicine.
  return action === 'confirm' ? { ok: true, patch, requireStatus: 'pending' } : { ok: true, patch }
}

export const MAX_BATCH = 20

/**
 * Validates a whole batch against what the database says about the referenced
 * brands and salts. All or nothing: the first bad row rejects the batch.
 * `today` ('YYYY-MM-DD', India) dates any row that arrived without a start date; the database
 * default would use the UTC date, a day behind India for the first 5.5 hours of each day.
 */
export function prepareBatch(body, { brandsById, knownSaltIds }, today) {
  const items = body?.medications
  if (!Array.isArray(items) || items.length === 0) return { ok: false, error: 'No medicines to save', index: null }
  if (items.length > MAX_BATCH) return { ok: false, error: `At most ${MAX_BATCH} medicines at a time`, index: null }

  const rows = []
  const seen = new Set()

  for (let index = 0; index < items.length; index++) {
    if (!items[index] || typeof items[index] !== 'object') return { ok: false, error: 'Invalid medicine', index }

    const merged = mergeDefaults(items[index], body.defaults)
    const brand = isUuid(merged.brand_id) ? brandsById.get(merged.brand_id) ?? null : null
    const checked = validateMedication(merged, brand)
    if (!checked.ok) return { ok: false, error: checked.error, index }

    for (const c of checked.row.custom_composition ?? []) {
      if (!knownSaltIds.has(c.salt_id)) return { ok: false, error: 'Unknown salt', index }
    }
    if (!checked.row.start_date && today) checked.row.start_date = today

    const key = openRowKey(checked.row)
    if (seen.has(key)) return { ok: false, error: 'The same medicine appears twice in this batch', index }
    seen.add(key)
    rows.push(checked.row)
  }

  return { ok: true, rows }
}
