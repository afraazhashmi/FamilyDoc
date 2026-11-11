import { describe, it, expect, vi } from 'vitest'
import { suggestPending } from './suggest'

const dolo = { id: 'b-dolo', name: 'Dolo 650', source: 'cdci', confidence: 0.95, salts: [] }
const deps = { findExact: vi.fn().mockResolvedValue(dolo), findSimilar: vi.fn(), resolveWithLLM: vi.fn(), cacheBrand: vi.fn() }

function fakeAdmin(open = []) {
  const inserted = []
  const completed = []
  return {
    inserted,
    completed,
    from: () => ({
      select: () => ({ eq: () => ({ in: async () => ({ data: open, error: null }) }) }),
      update: () => ({ eq: () => ({ in: async (_col, ids) => { completed.push(...ids); return { error: null } } }) }),
      insert: async rows => { inserted.push(...rows); return { error: null } },
    }),
  }
}
const args = over => ({
  deps, ownsPatient: true, userId: 'u1', patientId: 'p1', documentId: 'd1', docDate: '2026-10-01',
  medications: [{ name: 'Dolo 650', frequency: 'BD' }], ...over,
})

describe('suggestPending', () => {
  it('writes pending suggestions for a patient the caller owns', async () => {
    const admin = fakeAdmin()
    expect(await suggestPending(admin, args())).toBe(1)
    expect(admin.inserted[0]).toMatchObject({ patient_id: 'p1', user_id: 'u1', status: 'pending', entry_source: 'ocr' })
  })

  it('writes nothing for a patient the caller does not own', async () => {
    const admin = fakeAdmin()
    expect(await suggestPending(admin, args({ ownsPatient: false }))).toBe(0)
    expect(admin.inserted).toEqual([])
  })

  it('skips a medicine that is already open for the patient', async () => {
    const admin = fakeAdmin([{ brand_id: 'b-dolo', raw_name: 'Dolo 650', status: 'active' }])
    expect(await suggestPending(admin, args())).toBe(0)
    expect(admin.inserted).toEqual([])
  })

  it('still suggests a medicine whose earlier course has finished, and closes that course first', async () => {
    const admin = fakeAdmin([{ id: 'old', brand_id: 'b-dolo', raw_name: 'Dolo 650', status: 'active', end_date: '2000-01-01' }])
    expect(await suggestPending(admin, args())).toBe(1)
    expect(admin.completed).toEqual(['old'])
    expect(admin.inserted[0]).toMatchObject({ raw_name: 'Dolo 650', status: 'pending' })
  })

  it('never throws into the upload when the database fails', async () => {
    const admin = { from: () => { throw new Error('db down') } }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await suggestPending(admin, args())).toBe(0)
  })
})
