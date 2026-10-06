import { describe, it, expect } from 'vitest'
import { toBrand, makeDbDeps } from './db-deps'

const brandRow = {
  id: 'b1', name: 'Dolo 650', normalized_name: 'dolo 650', manufacturer: 'Micro Labs',
  source: 'cdci', confidence: '0.95',
  brand_salts: [{ strength_mg: '650', unit: 'mg', salts: { id: 's1', name: 'paracetamol', max_daily_mg: '3000' } }],
}

describe('toBrand', () => {
  it('maps a joined row into the resolver brand shape with numeric fields', () => {
    expect(toBrand(brandRow)).toEqual({
      id: 'b1', name: 'Dolo 650', normalizedName: 'dolo 650', manufacturer: 'Micro Labs',
      source: 'cdci', confidence: 0.95,
      salts: [{ saltId: 's1', name: 'paracetamol', strengthMg: 650, unit: 'mg', maxDailyMg: 3000 }],
    })
  })
  it('keeps unknown strengths and ceilings as null and tolerates no salts', () => {
    const b = toBrand({ ...brandRow, brand_salts: [{ strength_mg: null, unit: 'mg/5ml', salts: { id: 's2', name: 'x', max_daily_mg: null } }] })
    expect(b.salts[0]).toMatchObject({ strengthMg: null, maxDailyMg: null, unit: 'mg/5ml' })
    expect(toBrand({ ...brandRow, brand_salts: undefined }).salts).toEqual([])
  })
})

describe('makeDbDeps', () => {
  it('findExact returns the brand, or null when absent', async () => {
    const hit = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: brandRow, error: null }) }) }) }) }
    expect((await makeDbDeps(hit).findExact('dolo 650')).id).toBe('b1')
    const miss = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) }
    expect(await makeDbDeps(miss).findExact('nope')).toBeNull()
  })

  it('findExact throws on a database error so the resolver degrades to unresolved', async () => {
    const bad = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'boom' } }) }) }) }) }
    await expect(makeDbDeps(bad).findExact('x')).rejects.toThrow('boom')
  })

  it('findSimilar returns candidates with their salts and numeric similarity', async () => {
    const client = {
      rpc: async () => ({ data: [{ id: 'b1', name: 'Dolo 650', normalized_name: 'dolo 650', manufacturer: 'Micro Labs', source: 'cdci', confidence: '0.95', similarity: 0.64 }], error: null }),
      from: () => ({ select: () => ({ in: async () => ({ data: [{ brand_id: 'b1', strength_mg: '650', unit: 'mg', salts: { id: 's1', name: 'paracetamol', max_daily_mg: '3000' } }], error: null }) }) }),
    }
    const out = await makeDbDeps(client).findSimilar('dolo 65o')
    expect(out).toHaveLength(1)
    expect(out[0].similarity).toBe(0.64)
    expect(out[0].brand.salts[0].name).toBe('paracetamol')
  })

  it('findSimilar returns [] when nothing is close', async () => {
    const client = { rpc: async () => ({ data: [], error: null }), from: () => { throw new Error('should not query salts') } }
    expect(await makeDbDeps(client).findSimilar('zzz')).toEqual([])
  })

  it('never calls an LLM: both LLM deps return null', async () => {
    const d = makeDbDeps({})
    expect(await d.resolveWithLLM('anything')).toBeNull()
    expect(await d.cacheBrand('a', 'a', [])).toBeNull()
  })
})
