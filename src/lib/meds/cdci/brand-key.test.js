import { describe, it, expect } from 'vitest'
import { brandKey } from './brand-key'
import { normalizeBrandName } from '../normalize'

describe('brandKey', () => {
  it('uses the product plus its strength, matching how users write it', () => {
    expect(brandKey('Dolo 650 mg oral tablet')).toEqual({ key: 'dolo 650', form: 'oral tablet' })
    expect(brandKey('Thyronorm 50 mcg oral tablet').key).toBe('thyronorm 50')
  })

  it('keeps only the first strength of a combination and reads the form after the last', () => {
    expect(brandKey('Combiflam 400 mg + 325 mg oral tablet')).toEqual({
      key: 'combiflam 400',
      form: 'oral tablet',
    })
    expect(brandKey('Amlopres L 5 mg + 5 mg oral tablet').key).toBe('amlopres l 5')
  })

  it('reads a concentration strength and the form that follows it', () => {
    expect(brandKey('Azithral 500 mg/vial powder for solution for injection')).toEqual({
      key: 'azithral 500',
      form: 'powder for solution for injection',
    })
  })

  it('normalises hyphens in the form', () => {
    expect(brandKey('Omez 20 mg gastro-resistant oral capsule').form).toBe(
      'gastro resistant oral capsule'
    )
  })

  it('keeps decimal strengths', () => {
    expect(brandKey('Alprax 0.5 mg oral tablet').key).toBe('alprax 0.5')
  })

  it('handles a brand name with no strength', () => {
    expect(brandKey('Livogen')).toEqual({ key: 'livogen', form: '' })
  })

  it('returns an empty key for empty input', () => {
    expect(brandKey('')).toEqual({ key: '', form: '' })
    expect(brandKey(null)).toEqual({ key: '', form: '' })
  })

  it('always produces a key the resolver would produce for the same text', () => {
    for (const name of [
      'Dolo 650 mg oral tablet',
      'Zerodol-SP 100 mg + 325 mg + 15 mg oral tablet',
      'C-Praz 20 mg oral capsule',
      'Livogen',
    ]) {
      const { key } = brandKey(name)
      expect(normalizeBrandName(key).normalized).toBe(key)
    }
  })
})
