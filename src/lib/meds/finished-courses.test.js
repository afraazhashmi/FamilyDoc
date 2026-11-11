import { describe, it, expect } from 'vitest'
import { closeFinishedCourses } from './finished-courses'

const today = '2026-11-11'
const finished = { id: 'old', brand_id: 'b1', raw_name: 'Dolo 650', status: 'active', end_date: '2026-10-11' }
const running = { id: 'run', brand_id: 'b2', raw_name: 'Combiflam', status: 'active', end_date: '2026-11-14' }

function fakeClient(error = null) {
  const calls = []
  return {
    calls,
    from: table => ({
      update: values => ({
        eq: (col, val) => ({
          in: async (idCol, ids) => { calls.push({ table, values, col, val, idCol, ids }); return { error } },
        }),
      }),
    }),
  }
}

describe('closeFinishedCourses', () => {
  it('marks only the finished course of a product being added as completed', async () => {
    const client = fakeClient()
    const closed = await closeFinishedCourses(client, 'p1', [{ brand_id: 'b1', raw_name: 'Dolo 650' }, { brand_id: 'b2', raw_name: 'Combiflam' }], [finished, running], today)
    expect(closed).toBe(1)
    expect(client.calls).toEqual([
      { table: 'patient_medications', values: { status: 'completed' }, col: 'patient_id', val: 'p1', idCol: 'id', ids: ['old'] },
    ])
  })

  it('writes nothing when no finished course matches', async () => {
    const client = fakeClient()
    expect(await closeFinishedCourses(client, 'p1', [{ brand_id: 'b9', raw_name: 'Other' }], [finished, running], today)).toBe(0)
    expect(client.calls).toEqual([])
  })

  it('throws when the update fails, so the caller does not go on to insert', async () => {
    const client = fakeClient({ message: 'db down' })
    await expect(closeFinishedCourses(client, 'p1', [{ brand_id: 'b1', raw_name: 'Dolo 650' }], [finished], today)).rejects.toThrow('db down')
  })
})
