import { describe, it, expect } from 'vitest'
import { dropDuplicateOpenRows } from './review'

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
