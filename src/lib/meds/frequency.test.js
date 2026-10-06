import { describe, it, expect } from 'vitest'
import { parseFrequency } from './frequency'

describe('parseFrequency', () => {
  it('parses standard Latin abbreviations', () => {
    expect(parseFrequency('OD').perDay).toBe(1)
    expect(parseFrequency('BD').perDay).toBe(2)
    expect(parseFrequency('bid').perDay).toBe(2)
    expect(parseFrequency('TDS').perDay).toBe(3)
    expect(parseFrequency('tid').perDay).toBe(3)
    expect(parseFrequency('QID').perDay).toBe(4)
  })

  it('assigns conventional slots to abbreviations', () => {
    expect(parseFrequency('OD').slots).toEqual(['morning'])
    expect(parseFrequency('BD').slots).toEqual(['morning', 'night'])
    expect(parseFrequency('TDS').slots).toEqual(['morning', 'afternoon', 'night'])
    expect(parseFrequency('QID').slots)
      .toEqual(['morning', 'afternoon', 'evening', 'night'])
  })

  it('parses three-part positional notation as morning-afternoon-night', () => {
    expect(parseFrequency('1-0-1').slots).toEqual(['morning', 'night'])
    expect(parseFrequency('1-1-1').slots).toEqual(['morning', 'afternoon', 'night'])
    expect(parseFrequency('0-0-1').slots).toEqual(['night'])
    expect(parseFrequency('1-0-0').perDay).toBe(1)
  })

  it('parses four-part positional notation', () => {
    expect(parseFrequency('1-1-1-1').slots)
      .toEqual(['morning', 'afternoon', 'evening', 'night'])
    expect(parseFrequency('1-0-0-1').slots).toEqual(['morning', 'night'])
  })

  it('tolerates spaces around positional separators', () => {
    expect(parseFrequency('1 - 0 - 1').slots).toEqual(['morning', 'night'])
  })

  it('treats SOS and PRN as as-needed and never schedules them', () => {
    for (const code of ['SOS', 'sos', 'PRN', 'as needed']) {
      const r = parseFrequency(code)
      expect(r.asNeeded).toBe(true)
      expect(r.perDay).toBe(0)
      expect(r.slots).toEqual([])
    }
  })

  it('maps HS to a single night dose', () => {
    const r = parseFrequency('HS')
    expect(r.perDay).toBe(1)
    expect(r.slots).toEqual(['night'])
  })

  it('parses natural language frequencies', () => {
    expect(parseFrequency('once daily').perDay).toBe(1)
    expect(parseFrequency('twice daily').perDay).toBe(2)
    expect(parseFrequency('three times a day').perDay).toBe(3)
  })

  it('flags unparseable input rather than throwing', () => {
    for (const input of ['whenever', '', null, undefined, '9-9-9-9-9']) {
      const r = parseFrequency(input)
      expect(r.parsed).toBe(false)
      expect(r.perDay).toBeNull()
      expect(r.slots).toEqual([])
    }
  })

  it('preserves the original code verbatim', () => {
    expect(parseFrequency('1-0-1').code).toBe('1-0-1')
    expect(parseFrequency('  BD ').code).toBe('BD')
  })

  it('does not accept an absurd positional count as a real dose pattern', () => {
    for (const input of ['99-0-0', '0-0-50', '11-0-1']) expect(parseFrequency(input).parsed).toBe(false)
    expect(parseFrequency('2-0-2').unitsPerDay).toBe(4)
    expect(parseFrequency('10-0-0').parsed).toBe(true)
  })

  it('keeps perDay equal to slot count for every parsed non-PRN input', () => {
    for (const input of ['OD','BD','TDS','QID','1-0-1','1-1-1','0-0-1','1-0-0-1','HS']) {
      const r = parseFrequency(input)
      expect(r.perDay).toBe(r.slots.length)
    }
  })
})
