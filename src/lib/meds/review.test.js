import { describe, it, expect } from 'vitest'
import {
  dropDuplicateOpenRows, computeEndDate, indexSalts, saltsForRow, mergeTray, assembleReview,
} from './review'

describe('dropDuplicateOpenRows', () => {
  const existing = [
    { brand_id: 'b1', raw_name: 'Dolo 650', status: 'active' },
    { brand_id: null, raw_name: 'Mystery Pill', status: 'pending' },
    { brand_id: 'b2', raw_name: 'Old', status: 'stopped' },
  ]

  it('drops a row whose product is already open for the patient', () => {
    const { keep, duplicates } = dropDuplicateOpenRows(
      [{ brand_id: 'b1', raw_name: 'Dolo-650' }, { brand_id: 'b3', raw_name: 'Combiflam' }], existing)
    expect(keep.map(r => r.brand_id)).toEqual(['b3'])
    expect(duplicates.map(r => r.brand_id)).toEqual(['b1'])
  })

  it('matches unresolved rows by lower-cased name', () => {
    const { keep } = dropDuplicateOpenRows([{ brand_id: null, raw_name: 'MYSTERY PILL' }], existing)
    expect(keep).toEqual([])
  })

  it('does not treat a stopped row as open', () => {
    const { keep } = dropDuplicateOpenRows([{ brand_id: 'b2', raw_name: 'Old' }], existing)
    expect(keep).toHaveLength(1)
  })

  it('collapses repeats inside the new batch itself', () => {
    const { keep, duplicates } = dropDuplicateOpenRows(
      [{ brand_id: 'b9', raw_name: 'A' }, { brand_id: 'b9', raw_name: 'A again' }], [])
    expect(keep).toHaveLength(1)
    expect(duplicates).toHaveLength(1)
  })
})

describe('computeEndDate', () => {
  it('adds the duration to the start date', () => {
    expect(computeEndDate('2026-10-07', 5)).toBe('2026-10-12')
    expect(computeEndDate('2026-12-30', 5)).toBe('2027-01-04')
  })
  it('is null without a start or a whole-number duration', () => {
    expect(computeEndDate(null, 5)).toBeNull()
    expect(computeEndDate('2026-10-07', null)).toBeNull()
    expect(computeEndDate('not-a-date', 5)).toBeNull()
  })
})

const brandSalts = [
  { brand_id: 'b-dolo', strength_mg: '650', unit: 'mg', salts: { id: 's-para', name: 'paracetamol', max_daily_mg: '3000' } },
  { brand_id: 'b-combi', strength_mg: '325', unit: 'mg', salts: { id: 's-para', name: 'paracetamol', max_daily_mg: '3000' } },
  { brand_id: 'b-combi', strength_mg: '400', unit: 'mg', salts: { id: 's-ibu', name: 'ibuprofen', max_daily_mg: null } },
]
const idx = indexSalts(brandSalts, [{ id: 's-para', name: 'paracetamol', max_daily_mg: '3000' }])
const row = over => ({
  id: 'm1', raw_name: 'Dolo 650', brand_id: 'b-dolo', resolution_source: 'cdci', resolution_confidence: 0.95,
  frequency_code: 'BD', frequency_per_day: 2, food_relation: null, dose_text: null,
  status: 'active', end_date: null, custom_composition: null, ...over,
})
const review = (rows, rules = [], today = '2026-10-07') => assembleReview({ rows, ...idx, rules }, today)

describe('indexSalts / saltsForRow', () => {
  it('groups salts per brand with numeric strengths and ceilings', () => {
    expect(idx.saltsByBrand.get('b-combi')).toEqual([
      { saltId: 's-para', name: 'paracetamol', strengthMg: 325, maxDailyMg: 3000 },
      { saltId: 's-ibu', name: 'ibuprofen', strengthMg: 400, maxDailyMg: null },
    ])
  })
  it('reads a brand-less row from its custom composition', () => {
    const r = row({ brand_id: null, custom_composition: [{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }] })
    expect(saltsForRow(r, idx)).toEqual([{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }])
  })
  it('skips a custom salt it cannot find', () => {
    const r = row({ brand_id: null, custom_composition: [{ salt_id: 's-gone', strength_mg: 5, unit: 'mg' }] })
    expect(saltsForRow(r, idx)).toEqual([])
  })
})

describe('assembleReview', () => {
  it('finds a duplicate salt across different brands', () => {
    const { findings } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi' })])
    const dup = findings.find(f => f.type === 'duplicate_salt')
    expect(dup.salts).toEqual(['paracetamol'])
    expect(dup.medications.sort()).toEqual(['Combiflam', 'Dolo 650'])
    // 650*2 + 325*2 = 1950, under the 3000 ceiling
    expect(dup.severity).toBe('moderate')
  })

  it('counts a brand-less typed salt in the duplicate check', () => {
    const typed = row({
      id: 'm3', raw_name: 'paracetamol 500 mg', brand_id: null, resolution_source: 'user_confirmed',
      resolution_confidence: 1, custom_composition: [{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }],
    })
    const { findings } = review([row(), typed])
    expect(findings.some(f => f.type === 'duplicate_salt')).toBe(true)
  })

  it('leaves pending rows out of the checks and lists them as not counted', () => {
    const { findings, notCounted } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'pending' })])
    expect(findings.some(f => f.type === 'duplicate_salt')).toBe(false)
    expect(notCounted).toEqual([{ id: 'm2', name: 'Combiflam', reason: 'pending' }])
  })

  it('leaves out stopped rows and courses that have ended', () => {
    const { findings } = review([
      row(),
      row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'stopped' }),
      row({ id: 'm3', raw_name: 'Dolo again', brand_id: 'b-dolo', end_date: '2026-10-06' }),
    ])
    expect(findings.some(f => f.type === 'duplicate_salt')).toBe(false)
  })

  it('lists an unresolved active medicine as not counted and reports it as unverified input', () => {
    const { findings, notCounted } = review([
      row({ id: 'm9', raw_name: 'squiggle', brand_id: null, resolution_source: 'unresolved', resolution_confidence: 0 }),
    ])
    expect(notCounted).toEqual([{ id: 'm9', name: 'squiggle', reason: 'unresolved' }])
    expect(findings.some(f => f.type === 'unverified_input')).toBe(true)
  })

  it('names printed ingredients that were not recognised, so a partly checked medicine is visible', () => {
    const printedOnly = row({
      id: 'm5', raw_name: 'Newbrand', brand_id: null, resolution_source: 'strip_printed', resolution_confidence: 0.7,
      custom_composition: [{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }],
      verification: { outcome: 'printed_only', excludedSalts: ['tramadol'] },
    })
    const { notCounted } = review([printedOnly])
    expect(notCounted).toEqual([{ id: 'm5', name: 'Newbrand', reason: 'partial', detail: 'tramadol' }])
  })

  it('builds a schedule from the active rows only', () => {
    const { schedule } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'pending' })])
    expect(schedule.doses.map(d => d.medication)).toEqual(['Dolo 650', 'Dolo 650'])
  })

  it('returns empty results for a patient with no medicines', () => {
    expect(review([])).toEqual({
      findings: [], schedule: { doses: [], asNeeded: [], conflicts: [] }, notCounted: [], checked: 0,
    })
  })

  it('reports how many medicines were checked', () => {
    const { checked } = review([row(), row({ id: 'm2', raw_name: 'Combiflam', brand_id: 'b-combi' }), row({ id: 'm3', brand_id: 'b-dolo', status: 'pending' })])
    expect(checked).toBe(2)
  })
})

describe('mergeTray', () => {
  const existing = [row()]
  it('appends tray rows and reports ones already open', () => {
    const tray = [
      { id: 'tray-0', raw_name: 'Dolo 650', brand_id: 'b-dolo', status: 'active' },
      { id: 'tray-1', raw_name: 'Combiflam', brand_id: 'b-combi', status: 'active' },
    ]
    const { rows, duplicates } = mergeTray(existing, tray)
    expect(rows.map(r => r.id)).toEqual(['m1', 'tray-1'])
    expect(duplicates.map(r => r.id)).toEqual(['tray-0'])
  })
})
