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
})
