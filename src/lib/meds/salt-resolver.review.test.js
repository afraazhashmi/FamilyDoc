import { describe, it, expect, vi } from 'vitest'
import { resolveBrand } from './salt-resolver'

// Regression tests from the whole-branch review (finding I10).

const salts = [{ saltId: 's-ator', name: 'atorvastatin', strengthMg: 10, maxDailyMg: 80 }]
const atorva10 = { id: 'b-a10', name: 'Atorva 10', source: 'seed', confidence: 1, salts }

function deps(similar) {
  return {
    findExact: vi.fn().mockResolvedValue(null),
    findSimilar: vi.fn().mockResolvedValue(similar),
    resolveWithLLM: vi.fn().mockResolvedValue(null),
    cacheBrand: vi.fn().mockResolvedValue(null),
  }
}

describe('strength mismatch', () => {
  it('does not auto-accept a fuzzy match whose strength differs', async () => {
    const d = deps([{ brand: atorva10, similarity: 0.9 }])
    const r = await resolveBrand('Atorva 20', d)

    expect(r.status).toBe('needs_confirmation')
    expect(r.strengthMismatch).toBe(true)
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('still auto-accepts when the strengths agree', async () => {
    const r = await resolveBrand('Atorvaa 10', deps([{ brand: atorva10, similarity: 0.9 }]))
    expect(r.status).toBe('resolved')
  })

  it('does not auto-accept when the query names no strength but the brand has one', async () => {
    const alpro = {
      id: 'b-alpro', name: 'Alprocontin 1 mg oral tablet', source: 'cdci', confidence: 0.95, salts,
    }
    const d = deps([{ brand: alpro, similarity: 0.857 }])
    const r = await resolveBrand('Alprocontin', d)

    expect(r.status).toBe('needs_confirmation')
    expect(r.strengthMissing).toBe(true)
    expect(r.strengthMismatch).toBe(false)
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('asks for confirmation when the strength is garbled, such as "Dolo 65O"', async () => {
    const dolo = { id: 'b-dolo', name: 'Dolo 650', source: 'seed', confidence: 1, salts }
    const r = await resolveBrand('Dolo 65O', deps([{ brand: dolo, similarity: 0.9 }]))

    expect(r.status).toBe('needs_confirmation')
    expect(r.strengthMissing).toBe(true)
  })

  it('still auto-accepts a strength-less query against a brand that has no strength', async () => {
    const combiflam = { id: 'b-comb', name: 'Combiflam', source: 'seed', confidence: 1, salts }
    const r = await resolveBrand('Combiflem', deps([{ brand: combiflam, similarity: 0.9 }]))
    expect(r.status).toBe('resolved')
  })
})
