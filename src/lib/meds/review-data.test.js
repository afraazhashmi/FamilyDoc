import { describe, it, expect } from 'vitest'
import { loadBatchLookups } from './review-data'

const uuid = i => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`

describe('loadBatchLookups', () => {
  it('never queries for more than one row past the batch cap, so a huge body fails as a 400 not a 500', async () => {
    const asked = []
    const client = {
      from: () => ({ select: () => ({ in: async (_col, ids) => { asked.push(ids.length); return { data: [], error: null } } }) }),
    }
    const items = Array.from({ length: 500 }, (_, i) => ({ brand_id: uuid(i), custom_composition: [{ salt_id: uuid(1000 + i) }] }))
    await loadBatchLookups(client, items)
    expect(asked.length).toBe(2)
    expect(Math.max(...asked)).toBeLessThanOrEqual(21)
  })

  it('ignores non-uuid ids and a non-array body', async () => {
    const client = { from: () => { throw new Error('should not query') } }
    const out = await loadBatchLookups(client, [{ brand_id: 'nope' }, null])
    expect(out.brandsById.size).toBe(0)
    expect((await loadBatchLookups(client, 'x')).knownSaltIds.size).toBe(0)
  })
})
