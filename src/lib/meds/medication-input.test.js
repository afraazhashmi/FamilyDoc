import { describe, it, expect } from 'vitest'
import { openRowKey, mergeDefaults, validateMedication, buildPatch } from './medication-input'

const brand = { id: 'b1', source: 'cdci', confidence: 0.95 }
const base = over => ({
  raw_name: 'Dolo 650', resolution: 'brand', brand_id: 'b1', entry_source: 'manual',
  frequency_code: 'BD', food_relation: 'after', dose_text: '1 tablet', ...over,
})

describe('openRowKey', () => {
  it('keys a resolved row by brand and an unresolved one by lower-cased name', () => {
    expect(openRowKey({ brand_id: 'b1', raw_name: 'X' })).toBe('b1')
    expect(openRowKey({ brand_id: null, raw_name: 'Mystery Pill' })).toBe('raw:mystery pill')
  })
})

describe('mergeDefaults', () => {
  it('fills only the blanks', () => {
    const merged = mergeDefaults(
      { raw_name: 'A', duration_days: null, start_date: '2026-10-01' },
      { start_date: '2026-09-01', duration_days: 5, prescribed_by: 'Dr Rao' }
    )
    expect(merged).toMatchObject({ start_date: '2026-10-01', duration_days: 5, prescribed_by: 'Dr Rao' })
  })
  it('works with no defaults', () => {
    expect(mergeDefaults({ raw_name: 'A' }, undefined)).toEqual({ raw_name: 'A' })
  })
})

describe('validateMedication', () => {
  it('builds an insert row from a typed brand, deriving trust from the database', () => {
    const r = validateMedication(base({ resolution_confidence: 1, resolution_source: 'seed' }), brand)
    expect(r.ok).toBe(true)
    expect(r.row).toMatchObject({
      raw_name: 'Dolo 650', brand_id: 'b1', resolution_source: 'cdci', resolution_confidence: 0.95,
      frequency_code: 'BD', frequency_per_day: 2, food_relation: 'after', status: 'active', entry_source: 'manual',
    })
  })

  it('caps a verified strip brand at 0.95', () => {
    const r = validateMedication(base({ entry_source: 'strip' }), { id: 'b1', source: 'seed', confidence: 1 })
    expect(r.row.resolution_confidence).toBe(0.95)
    expect(r.row.resolution_source).toBe('seed')
  })

  it('rejects resolution brand with no brand found', () => {
    expect(validateMedication(base(), null)).toEqual({ ok: false, error: 'Unknown brand' })
  })

  it('stores a printed-only strip with fixed 0.7 confidence and its composition', () => {
    const comp = [{ salt_id: 's1', strength_mg: 500, unit: 'mg' }]
    const r = validateMedication(
      { raw_name: 'Newbrand', resolution: 'strip_printed', entry_source: 'strip', custom_composition: comp }, null)
    expect(r.ok).toBe(true)
    expect(r.row).toMatchObject({ brand_id: null, resolution_source: 'strip_printed', resolution_confidence: 0.7 })
    expect(r.row.custom_composition).toEqual(comp)
  })

  it('requires a composition for strip_printed and for brand-less user_confirmed rows', () => {
    expect(validateMedication({ raw_name: 'X', resolution: 'strip_printed', entry_source: 'strip' }, null).ok).toBe(false)
    expect(validateMedication({ raw_name: 'X', resolution: 'user_confirmed', entry_source: 'manual' }, null).ok).toBe(false)
  })

  it('accepts a typed generic salt as user_confirmed at 1.0', () => {
    const r = validateMedication({
      raw_name: 'paracetamol 500 mg', resolution: 'user_confirmed', entry_source: 'manual',
      custom_composition: [{ salt_id: 's1', strength_mg: 500, unit: 'mg' }],
    }, null)
    expect(r.ok).toBe(true)
    expect(r.row.resolution_confidence).toBe(1)
  })

  it('accepts a user-resolved mismatch that keeps the database brand, never above the brand\'s own trust', () => {
    const r = validateMedication(base({ resolution: 'user_confirmed' }), brand)
    expect(r.ok).toBe(true)
    expect(r.row).toMatchObject({ brand_id: 'b1', resolution_source: 'user_confirmed', resolution_confidence: 0.95 })
    // A client cannot lift a weak brand to full trust by asking for user_confirmed.
    const weak = validateMedication(base({ resolution: 'user_confirmed' }), { id: 'b1', source: 'llm', confidence: 0.5 })
    expect(weak.row.resolution_confidence).toBe(0.5)
    const seed = validateMedication(base({ resolution: 'user_confirmed' }), { id: 'b1', source: 'seed', confidence: 1 })
    expect(seed.row.resolution_confidence).toBe(0.95)
  })

  it('keeps typed generic salts at full trust: the user picked the salt from our list', () => {
    const r = validateMedication({
      raw_name: 'paracetamol 500 mg', resolution: 'user_confirmed', entry_source: 'manual',
      custom_composition: [{ salt_id: 's1', strength_mg: 500, unit: 'mg' }],
    }, null)
    expect(r.row.resolution_confidence).toBe(1)
  })

  it('saves unresolved text with confidence 0 and no brand or composition', () => {
    const r = validateMedication({ raw_name: 'squiggle', resolution: 'unresolved', entry_source: 'manual' }, null)
    expect(r.row).toMatchObject({ brand_id: null, resolution_source: 'unresolved', resolution_confidence: 0 })
    expect(validateMedication({ raw_name: 'x', resolution: 'unresolved', entry_source: 'manual', brand_id: 'b1' }, brand).ok).toBe(false)
  })

  it('rejects an unparseable frequency, a bad food relation, and a bad duration', () => {
    expect(validateMedication(base({ frequency_code: 'whenever' }), brand)).toEqual({ ok: false, error: 'Unrecognised frequency' })
    expect(validateMedication(base({ food_relation: 'during' }), brand).ok).toBe(false)
    expect(validateMedication(base({ duration_days: 0 }), brand).ok).toBe(false)
    expect(validateMedication(base({ duration_days: 5000 }), brand).ok).toBe(false)
    expect(validateMedication(base({ duration_days: 2.5 }), brand).ok).toBe(false)
  })

  it('stores a missing frequency as null so exposure stays unknown', () => {
    const r = validateMedication(base({ frequency_code: '' }), brand)
    expect(r.ok).toBe(true)
    expect(r.row.frequency_code).toBeNull()
    expect(r.row.frequency_per_day).toBeNull()
  })

  it('rejects an empty name, an unknown entry source and bad dates', () => {
    expect(validateMedication(base({ raw_name: '  ' }), brand).ok).toBe(false)
    expect(validateMedication(base({ entry_source: 'ocr' }), brand).ok).toBe(false)
    expect(validateMedication(base({ start_date: '07/10/2026' }), brand).ok).toBe(false)
  })

  it('rejects a malformed composition', () => {
    const bad = c => validateMedication({ raw_name: 'x', resolution: 'strip_printed', entry_source: 'strip', custom_composition: c }, null).ok
    expect(bad([])).toBe(false)
    expect(bad([{ strength_mg: 5, unit: 'mg' }])).toBe(false)
    expect(bad([{ salt_id: 's1', strength_mg: -1, unit: 'mg' }])).toBe(false)
  })

  it('validates reminder times and requires times when enabled', () => {
    expect(validateMedication(base({ reminder_times: ['08:00', '20:30'], reminders_enabled: true }), brand).ok).toBe(true)
    expect(validateMedication(base({ reminder_times: ['25:00'] }), brand).ok).toBe(false)
    expect(validateMedication(base({ reminder_times: [], reminders_enabled: true }), brand).ok).toBe(false)
  })
})

describe('verification record', () => {
  const B = '11111111-1111-4111-8111-111111111111'
  const strip = over => ({ raw_name: 'Dolo 650', resolution: 'brand', brand_id: B, entry_source: 'strip', ...over })
  const good = { outcome: 'verified', brandId: B, viaCandidate: false, differences: [], excludedSalts: [], printed: [{ salt: 'Paracetamol IP', strength: 650, unit: 'mg' }], expiry: '08/2027', extra: 'x'.repeat(5000) }
  const b = { id: B, source: 'cdci', confidence: 0.95 }

  it('keeps only whitelisted fields of a consistent strip verification', () => {
    const r = validateMedication(strip({ verification: good }), b)
    expect(r.ok).toBe(true)
    expect(Object.keys(r.row.verification).sort()).toEqual(['brandId', 'differences', 'excludedSalts', 'expiry', 'outcome', 'printed', 'viaCandidate'])
  })

  it('drops a verification sent with a manual entry, so it cannot earn a "matches database" badge', () => {
    const r = validateMedication(strip({ entry_source: 'manual', verification: good }), b)
    expect(r.ok).toBe(true)
    expect(r.row.verification).toBeNull()
  })

  it('rejects a verification whose outcome contradicts how the row was resolved', () => {
    expect(validateMedication(strip({ resolution: 'unresolved', brand_id: undefined, verification: good }), null).ok).toBe(false)
    expect(validateMedication(strip({ verification: { ...good, brandId: '22222222-2222-4222-8222-222222222222' } }), b).ok).toBe(false)
    expect(validateMedication(strip({ verification: { ...good, outcome: 'sparkling' } }), b).ok).toBe(false)
    expect(validateMedication(strip({ verification: { ...good, outcome: 'printed_only' } }), b).ok).toBe(false)
  })

  it('rejects an oversized verification', () => {
    const many = Array.from({ length: 50 }, () => ({ name: 'x', kind: 'extra', printedMg: 1, dbMg: null }))
    expect(validateMedication(strip({ verification: { ...good, differences: many } }), b).ok).toBe(false)
  })

  it('accepts a printed-only strip with excluded salt names', () => {
    const comp = [{ salt_id: 's1', strength_mg: 500, unit: 'mg' }]
    const r = validateMedication({
      raw_name: 'Newbrand', resolution: 'strip_printed', entry_source: 'strip', custom_composition: comp,
      verification: { outcome: 'printed_only', brandId: null, viaCandidate: false, differences: [], excludedSalts: ['tramadol'], printed: [], expiry: null },
    }, null)
    expect(r.ok).toBe(true)
    expect(r.row.verification.excludedSalts).toEqual(['tramadol'])
  })
})

describe('composition hygiene', () => {
  const comp = c => validateMedication({ raw_name: 'x', resolution: 'strip_printed', entry_source: 'strip', custom_composition: c }, null)

  it('rebuilds each entry from known fields only', () => {
    const r = comp([{ salt_id: 's1', strength_mg: 5, unit: 'mg', evil: 'x', nested: { a: 1 } }])
    expect(r.ok).toBe(true)
    expect(r.row.custom_composition).toEqual([{ salt_id: 's1', strength_mg: 5, unit: 'mg' }])
  })

  it('rejects a repeated salt (it would double the exposure) and an oversized unit', () => {
    expect(comp([{ salt_id: 's1', strength_mg: 5, unit: 'mg' }, { salt_id: 's1', strength_mg: 5, unit: 'mg' }]).ok).toBe(false)
    expect(comp([{ salt_id: 's1', strength_mg: 5, unit: 'x'.repeat(30) }]).ok).toBe(false)
  })
})

describe('buildPatch', () => {
  it('confirm sets active, applies edits, and only applies to a pending row', () => {
    const r = buildPatch({ action: 'confirm', frequency_code: 'TDS', duration_days: 5 })
    expect(r).toEqual({
      ok: true, requireStatus: 'pending',
      patch: { status: 'active', frequency_code: 'TDS', frequency_per_day: 3, duration_days: 5 },
    })
  })

  it('refuses to clear the start date, which is required', () => {
    expect(buildPatch({ action: 'edit', start_date: null }).ok).toBe(false)
    expect(buildPatch({ action: 'edit', start_date: '' }).ok).toBe(false)
  })

  it('turns reminders off when the times are cleared, so none is left on with nothing to fire', () => {
    expect(buildPatch({ action: 'edit', reminder_times: [] }).patch).toEqual({ reminder_times: [], reminders_enabled: false })
  })
  it('stop sets stopped and ignores other fields', () => {
    expect(buildPatch({ action: 'stop', dose_text: 'x' })).toEqual({ ok: true, patch: { status: 'stopped' } })
  })
  it('edit changes reminders without touching status', () => {
    const r = buildPatch({ action: 'edit', reminder_times: ['09:00'], reminders_enabled: true })
    expect(r.patch).toEqual({ reminder_times: ['09:00'], reminders_enabled: true })
  })
  it('never lets a client change trust fields', () => {
    const r = buildPatch({ action: 'edit', resolution_source: 'seed', brand_id: 'b9', user_id: 'u9', dose_text: '2 tablets' })
    expect(r.patch).toEqual({ dose_text: '2 tablets' })
  })
  it('rejects an unknown action, an empty edit, and a bad frequency', () => {
    expect(buildPatch({ action: 'delete' }).ok).toBe(false)
    expect(buildPatch({ action: 'edit' }).ok).toBe(false)
    expect(buildPatch({ action: 'edit', frequency_code: 'whenever' }).ok).toBe(false)
  })
})
