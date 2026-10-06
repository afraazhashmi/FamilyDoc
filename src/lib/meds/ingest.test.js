import { describe, it, expect, vi } from 'vitest'
import { buildPendingRows } from './ingest'

const dolo = { id: 'b-dolo', name: 'Dolo 650', source: 'cdci', confidence: 0.95, salts: [] }
const deps = over => ({
  findExact: vi.fn().mockResolvedValue(null),
  findSimilar: vi.fn().mockResolvedValue([]),
  resolveWithLLM: vi.fn().mockResolvedValue(null),
  cacheBrand: vi.fn().mockResolvedValue(null),
  ...over,
})
const base = { user_id: 'u1', patient_id: 'p1', document_id: 'doc1' }
const run = (meds, d = deps(), docDate = '2026-10-01') => buildPendingRows(meds, { deps: d, base, docDate })

describe('buildPendingRows', () => {
  it('resolves a known brand and keeps the prescription details, as a pending ocr row', async () => {
    const [row] = await run(
      [{ name: 'Tab Dolo 650', dosage: '1 tablet', frequency: 'BD', duration_days: 5, food_relation: 'after' }],
      deps({ findExact: vi.fn().mockResolvedValue(dolo) }))
    expect(row).toMatchObject({
      ...base, raw_name: 'Tab Dolo 650', brand_id: 'b-dolo', resolution_source: 'cdci', resolution_confidence: 0.95,
      dose_text: '1 tablet', frequency_code: 'BD', frequency_per_day: 2, food_relation: 'after', duration_days: 5,
      start_date: '2026-10-01', status: 'pending', entry_source: 'ocr',
    })
  })

  it('marks an unknown medicine unresolved with no brand and zero confidence', async () => {
    const [row] = await run([{ name: 'Squiggle' }])
    expect(row).toMatchObject({ brand_id: null, resolution_source: 'unresolved', resolution_confidence: 0, status: 'pending' })
  })

  it('does not auto-resolve a fuzzy candidate that needs confirmation', async () => {
    const d = deps({ findSimilar: vi.fn().mockResolvedValue([{ brand: dolo, similarity: 0.6 }]) })
    const [row] = await run([{ name: 'Dolo 65O' }], d)
    expect(row.brand_id).toBeNull()
    expect(row.resolution_source).toBe('unresolved')
  })

  it('never caches an LLM guess', async () => {
    const d = deps()
    await run([{ name: 'Squiggle' }], d)
    expect(d.cacheBrand).not.toHaveBeenCalled()
  })

  it('drops an unparseable frequency, a bad food relation and a bad duration instead of storing them', async () => {
    const [row] = await run([{ name: 'X', frequency: 'whenever', food_relation: 'during', duration_days: 0 }])
    expect(row).toMatchObject({ frequency_code: null, frequency_per_day: null, food_relation: null, duration_days: null })
    const [row2] = await run([{ name: 'Y', duration_days: 2.5 }])
    expect(row2.duration_days).toBeNull()
  })

  it('omits start_date when the document has no date so the database default applies', async () => {
    const [row] = await run([{ name: 'X' }], deps(), null)
    expect('start_date' in row).toBe(false)
  })

  it('skips blank or non-string names, tolerates junk input, and caps the count', async () => {
    expect(await run([{ name: '  ' }, { name: 5 }, null, {}])).toEqual([])
    expect(await run(null)).toEqual([])
    expect(await run('nope')).toEqual([])
    const many = Array.from({ length: 50 }, (_, i) => ({ name: `Med${i}` }))
    expect(await run(many)).toHaveLength(30)
  })

  it('degrades to unresolved when the database errors, rather than throwing', async () => {
    const d = deps({ findExact: vi.fn().mockRejectedValue(new Error('db down')) })
    const [row] = await run([{ name: 'Dolo 650' }], d)
    expect(row.resolution_source).toBe('unresolved')
  })

  it('never emits an active row', async () => {
    const rows = await run([{ name: 'A' }, { name: 'B' }], deps({ findExact: vi.fn().mockResolvedValue(dolo) }))
    expect(rows.every(r => r.status === 'pending')).toBe(true)
  })
})
