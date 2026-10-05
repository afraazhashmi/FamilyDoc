import { describe, it, expect } from 'vitest'
import { parseFrequency } from './frequency'

// Regression tests from the whole-branch review (findings I2, I4).

describe('units per day and bedtime', () => {
  it('sums positional counts into unitsPerDay', () => {
    expect(parseFrequency('2-0-2').unitsPerDay).toBe(4)
    expect(parseFrequency('1-0-1').unitsPerDay).toBe(2)
  })

  it('uses perDay for abbreviations, 0 for as-needed and null when unparsed', () => {
    expect(parseFrequency('TDS').unitsPerDay).toBe(3)
    expect(parseFrequency('SOS').unitsPerDay).toBe(0)
    expect(parseFrequency('whenever').unitsPerDay).toBeNull()
  })

  it('marks HS as at-bedtime and other codes as not', () => {
    expect(parseFrequency('HS').atBedtime).toBe(true)
    expect(parseFrequency('BD').atBedtime).toBe(false)
  })
})
