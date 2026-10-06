import { describe, it, expect } from 'vitest'
import { todayInIndia } from './dates'

describe('todayInIndia', () => {
  it('uses the Indian calendar date, not UTC', () => {
    // 20:00 UTC on 7 Oct is 01:30 IST on 8 Oct.
    expect(todayInIndia(new Date('2026-10-07T20:00:00Z'))).toBe('2026-10-08')
    expect(todayInIndia(new Date('2026-10-07T10:00:00Z'))).toBe('2026-10-07')
  })
})
