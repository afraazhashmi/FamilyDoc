import { describe, it, expect } from 'vitest'
import { prepareBatch } from './medication-input'

const B1 = '11111111-1111-4111-8111-111111111111'
const B2 = '22222222-2222-4222-8222-222222222222'
const S1 = '33333333-3333-4333-8333-333333333333'
const lookups = {
  brandsById: new Map([
    [B1, { id: B1, source: 'cdci', confidence: 0.95 }],
    [B2, { id: B2, source: 'seed', confidence: 1 }],
  ]),
  knownSaltIds: new Set([S1]),
}
const item = over => ({ raw_name: 'Dolo 650', resolution: 'brand', brand_id: B1, entry_source: 'manual', frequency_code: 'BD', ...over })

describe('prepareBatch', () => {
  it('validates every row and applies shared defaults without overriding a row', () => {
    const r = prepareBatch({
      medications: [item(), item({ raw_name: 'Combiflam', brand_id: B2, duration_days: 3 })],
      defaults: { start_date: '2026-10-07', duration_days: 5, prescribed_by: 'Dr Rao' },
    }, lookups)
    expect(r.ok).toBe(true)
    expect(r.rows.map(x => x.duration_days)).toEqual([5, 3])
    expect(r.rows.every(x => x.start_date === '2026-10-07' && x.prescribed_by === 'Dr Rao')).toBe(true)
  })

  it('dates a row today in India when no start date was given, and keeps a given one', () => {
    const r = prepareBatch({ medications: [item(), item({ raw_name: 'Combiflam', brand_id: B2, start_date: '2026-10-01' })] }, lookups, '2026-10-07')
    expect(r.rows.map(x => x.start_date)).toEqual(['2026-10-07', '2026-10-01'])
  })

  it('is all-or-nothing: one bad row rejects the batch and names its index', () => {
    const r = prepareBatch({ medications: [item(), item({ raw_name: 'Combiflam', brand_id: B2, frequency_code: 'whenever' })] }, lookups)
    expect(r).toEqual({ ok: false, error: 'Unrecognised frequency', index: 1 })
  })

  it('rejects a brand id that does not exist (forged or stale)', () => {
    const r = prepareBatch({ medications: [item({ brand_id: '99999999-9999-4999-8999-999999999999' })] }, lookups)
    expect(r).toEqual({ ok: false, error: 'Unknown brand', index: 0 })
  })

  it('rejects a composition naming a salt we do not hold', () => {
    const r = prepareBatch({ medications: [{
      raw_name: 'x', resolution: 'strip_printed', entry_source: 'strip',
      custom_composition: [{ salt_id: '99999999-9999-4999-8999-999999999999', strength_mg: 5, unit: 'mg' }],
    }] }, lookups)
    expect(r).toEqual({ ok: false, error: 'Unknown salt', index: 0 })
  })

  it('accepts a composition of known salts', () => {
    const r = prepareBatch({ medications: [{
      raw_name: 'paracetamol 500 mg', resolution: 'user_confirmed', entry_source: 'manual',
      custom_composition: [{ salt_id: S1, strength_mg: 500, unit: 'mg' }],
    }] }, lookups)
    expect(r.ok).toBe(true)
  })

  it('rejects the same product twice in one batch', () => {
    const r = prepareBatch({ medications: [item(), item({ raw_name: 'Dolo 650 again' })] }, lookups)
    expect(r).toEqual({ ok: false, error: 'The same medicine appears twice in this batch', index: 1 })
  })

  it('rejects an empty, oversized or malformed batch', () => {
    expect(prepareBatch({ medications: [] }, lookups).ok).toBe(false)
    expect(prepareBatch({ medications: Array.from({ length: 21 }, (_, i) => item({ raw_name: `m${i}`, resolution: 'unresolved', brand_id: undefined })) }, lookups).ok).toBe(false)
    expect(prepareBatch({}, lookups).ok).toBe(false)
    expect(prepareBatch({ medications: [null] }, lookups).ok).toBe(false)
  })
})
