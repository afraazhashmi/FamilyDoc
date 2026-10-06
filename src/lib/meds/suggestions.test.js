import { describe, it, expect } from 'vitest'
import { cleanQuery, toSuggestion } from './suggestions'

describe('cleanQuery', () => {
  it('normalises like the resolver and strips wildcard characters', () => {
    expect(cleanQuery('Tab. Dolo-650')).toBe('dolo 650')
    expect(cleanQuery("dolo%_'; xyz")).toBe('dolo xyz')
  })
  it('returns an empty string for non-strings and caps the length', () => {
    expect(cleanQuery(null)).toBe('')
    expect(cleanQuery('a'.repeat(200)).length).toBe(60)
  })
})

describe('toSuggestion', () => {
  it('shapes a brand row', () => {
    expect(toSuggestion({ kind: 'brand', id: 'b1', label: 'Dolo 650', detail: 'paracetamol 650 mg · Micro Labs', rank: 1.2 }))
      .toEqual({ key: 'brand:b1', kind: 'brand', id: 'b1', label: 'Dolo 650', detail: 'paracetamol 650 mg · Micro Labs' })
  })
  it('shapes a salt row as a generic', () => {
    expect(toSuggestion({ kind: 'salt', id: 's1', label: 'paracetamol', detail: 'generic', rank: 1 }))
      .toEqual({ key: 'salt:s1', kind: 'salt', id: 's1', label: 'paracetamol', detail: 'generic' })
  })
})
