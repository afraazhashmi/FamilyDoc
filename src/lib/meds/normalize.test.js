import { describe, it, expect } from 'vitest'
import { normalizeBrandName } from './normalize'

describe('normalizeBrandName', () => {
  it('lowercases and strips punctuation', () => {
    expect(normalizeBrandName('Dolo-650').normalized).toBe('dolo 650')
  })

  it('strips form words', () => {
    expect(normalizeBrandName('Tab. Dolo 650').normalized).toBe('dolo 650')
    expect(normalizeBrandName('Cap Mox 500').normalized).toBe('mox 500')
    expect(normalizeBrandName('Syp Crocin').normalized).toBe('crocin')
  })

  it('collapses whitespace', () => {
    expect(normalizeBrandName('  Dolo   650  ').normalized).toBe('dolo 650')
  })

  it('normalizes a unit suffix to a bare number', () => {
    expect(normalizeBrandName('Dolo 650mg').normalized).toBe('dolo 650')
    expect(normalizeBrandName('Dolo650').normalized).toBe('dolo 650')
  })

  it('extracts strength and unit', () => {
    const r = normalizeBrandName('Dolo 650mg')
    expect(r.strength).toBe(650)
    expect(r.unit).toBe('mg')
    expect(r.base).toBe('dolo')
  })

  it('defaults unit to null when absent', () => {
    expect(normalizeBrandName('Dolo 650').unit).toBeNull()
  })

  it('handles a non-trailing strength', () => {
    const r = normalizeBrandName('Augmentin 625 Duo')
    expect(r.normalized).toBe('augmentin 625 duo')
    expect(r.base).toBe('augmentin duo')
    expect(r.strength).toBe(625)
  })

  it('handles brands with no strength', () => {
    const r = normalizeBrandName('Zerodol-SP')
    expect(r.normalized).toBe('zerodol sp')
    expect(r.base).toBe('zerodol sp')
    expect(r.strength).toBeNull()
  })

  it('preserves decimal strengths', () => {
    expect(normalizeBrandName('Alprax 0.5').strength).toBe(0.5)
    expect(normalizeBrandName('Alprax 0.5').normalized).toBe('alprax 0.5')
  })

  it('returns empty output for empty or nullish input', () => {
    for (const input of ['', '   ', null, undefined]) {
      const r = normalizeBrandName(input)
      expect(r.normalized).toBe('')
      expect(r.base).toBe('')
      expect(r.strength).toBeNull()
    }
  })

  it('does not strip a form word that is part of a brand name', () => {
    expect(normalizeBrandName('Tablet Taxim').normalized).toBe('taxim')
    expect(normalizeBrandName('Capex').normalized).toBe('capex')
  })
})
