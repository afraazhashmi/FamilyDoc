import { describe, it, expect, vi } from 'vitest'
import { resolveBrand, AUTO_ACCEPT, CANDIDATE_MIN } from './salt-resolver'

const doloSalts = [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650, maxDailyMg: 3000 }]
const doloBrand = { id: 'b-dolo', name: 'Dolo 650', source: 'seed', confidence: 1, salts: doloSalts }

function deps(over = {}) {
  return {
    findExact: vi.fn().mockResolvedValue(null),
    findSimilar: vi.fn().mockResolvedValue([]),
    resolveWithLLM: vi.fn().mockResolvedValue(null),
    cacheBrand: vi.fn().mockResolvedValue(null),
    ...over,
  }
}

describe('resolveBrand', () => {
  it('returns an exact match at full confidence', async () => {
    const d = deps({ findExact: vi.fn().mockResolvedValue(doloBrand) })
    const r = await resolveBrand('Tab. Dolo-650', d)

    expect(r.status).toBe('resolved')
    expect(r.source).toBe('seed')
    expect(r.confidence).toBe(1)
    expect(r.salts).toEqual(doloSalts)
    expect(d.findExact).toHaveBeenCalledWith('dolo 650')
  })

  it('does not call fuzzy or LLM lookup after an exact hit', async () => {
    const d = deps({ findExact: vi.fn().mockResolvedValue(doloBrand) })
    await resolveBrand('Dolo 650', d)

    expect(d.findSimilar).not.toHaveBeenCalled()
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('auto-accepts a similarity at or above the threshold', async () => {
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: doloBrand, similarity: 0.9 }]),
    })
    // Same strength as the brand ('Dolo 650'), so only the similarity decides. A
    // garbled strength such as 'Dolo 65O' is covered in salt-resolver.review.test.js.
    const r = await resolveBrand('Dolo-650', d)

    expect(r.status).toBe('resolved')
    expect(r.confidence).toBe(0.9)
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('caps auto-accepted confidence at the stored brand confidence', async () => {
    const shaky = { ...doloBrand, source: 'llm', confidence: 0.5 }
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: shaky, similarity: 0.95 }]),
    })
    const r = await resolveBrand('Dolo 650', d)

    expect(r.confidence).toBe(0.5)
  })

  it('returns a confirmation candidate in the middle band', async () => {
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: doloBrand, similarity: 0.6 }]),
    })
    const r = await resolveBrand('Dolar 650', d)

    expect(r.status).toBe('needs_confirmation')
    expect(r.candidate.id).toBe('b-dolo')
    expect(r.similarity).toBe(0.6)
    expect(d.resolveWithLLM).not.toHaveBeenCalled()
  })

  it('falls through to the LLM below the candidate threshold', async () => {
    const llmResult = { name: 'Xyzal 5', salts: [{ name: 'levocetirizine', strengthMg: 5 }] }
    const cached = {
      id: 'b-new', name: 'Xyzal 5', source: 'llm', confidence: 0.5,
      salts: [{ saltId: 's-lc', name: 'levocetirizine', strengthMg: 5, maxDailyMg: 5 }],
    }
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([{ brand: doloBrand, similarity: 0.2 }]),
      resolveWithLLM: vi.fn().mockResolvedValue(llmResult),
      cacheBrand: vi.fn().mockResolvedValue(cached),
    })
    const r = await resolveBrand('Xyzal 5', d)

    expect(r.status).toBe('resolved')
    expect(r.source).toBe('llm')
    expect(r.confidence).toBe(0.5)
    expect(d.cacheBrand).toHaveBeenCalledWith('Xyzal 5', 'xyzal 5', llmResult.salts)
  })

  it('reports unresolved when every strategy fails', async () => {
    const r = await resolveBrand('Squiggle', deps())

    expect(r.status).toBe('unresolved')
    expect(r.source).toBe('unresolved')
    expect(r.confidence).toBe(0)
    expect(r.salts).toEqual([])
  })

  it('reports unresolved when the LLM returns no salts', async () => {
    const d = deps({ resolveWithLLM: vi.fn().mockResolvedValue({ name: 'X', salts: [] }) })
    const r = await resolveBrand('Squiggle', d)

    expect(r.status).toBe('unresolved')
    expect(d.cacheBrand).not.toHaveBeenCalled()
  })

  it('reports unresolved for empty input without calling any dependency', async () => {
    const d = deps()
    const r = await resolveBrand('   ', d)

    expect(r.status).toBe('unresolved')
    expect(d.findExact).not.toHaveBeenCalled()
  })

  it('survives a dependency throwing and degrades to unresolved', async () => {
    const d = deps({ resolveWithLLM: vi.fn().mockRejectedValue(new Error('groq down')) })
    const r = await resolveBrand('Squiggle', d)

    expect(r.status).toBe('unresolved')
  })

  it('picks the best candidate when several are returned', async () => {
    const other = { ...doloBrand, id: 'b-other', name: 'Dolar' }
    const d = deps({
      findSimilar: vi.fn().mockResolvedValue([
        { brand: other, similarity: 0.5 },
        { brand: doloBrand, similarity: 0.92 },
      ]),
    })
    const r = await resolveBrand('Dolo 650', d)

    expect(r.status).toBe('resolved')
    expect(r.brand.id).toBe('b-dolo')
  })

  it('exports thresholds in the documented order', () => {
    expect(AUTO_ACCEPT).toBe(0.85)
    expect(CANDIDATE_MIN).toBe(0.45)
    expect(AUTO_ACCEPT).toBeGreaterThan(CANDIDATE_MIN)
  })
})
