import { describe, it, expect } from 'vitest'
import { parsePrinted, STRIP_PROMPT } from './strip-read'

describe('parsePrinted', () => {
  it('maps the model JSON into the printed shape', () => {
    const p = parsePrinted({
      brand_name: ' Dolo 650 ', strength_text: '650 mg', manufacturer: 'Micro Labs', expiry: '08/2027',
      composition: [{ salt: 'Paracetamol IP', strength: 650, unit: 'MG' }],
    })
    expect(p).toEqual({
      brandName: 'Dolo 650', strengthText: '650 mg', manufacturer: 'Micro Labs', expiry: '08/2027',
      composition: [{ salt: 'Paracetamol IP', strength: 650, unit: 'mg' }],
    })
  })

  it('accepts numeric strings and drops rows without a salt name', () => {
    const p = parsePrinted({ composition: [
      { salt: 'Ibuprofen', strength: '400', unit: 'mg' },
      { salt: '', strength: 5, unit: 'mg' },
      { strength: 5, unit: 'mg' },
      null,
    ] })
    expect(p.composition).toEqual([{ salt: 'Ibuprofen', strength: 400, unit: 'mg' }])
  })

  it('turns unreadable fields into null and a missing composition into []', () => {
    expect(parsePrinted({ brand_name: null, composition: null })).toEqual({
      brandName: null, strengthText: null, manufacturer: null, expiry: null, composition: [],
    })
    expect(parsePrinted(null).composition).toEqual([])
    expect(parsePrinted('garbage').brandName).toBeNull()
  })

  it('keeps an unreadable strength as null instead of guessing', () => {
    const p = parsePrinted({ composition: [{ salt: 'Zinc', strength: 'forty', unit: 'mg' }] })
    expect(p.composition).toEqual([{ salt: 'Zinc', strength: null, unit: 'mg' }])
  })

  it('caps the composition length', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ salt: `s${i}`, strength: 1, unit: 'mg' }))
    expect(parsePrinted({ composition: many }).composition).toHaveLength(12)
  })
})

describe('STRIP_PROMPT', () => {
  it('forbids filling gaps from knowledge', () => {
    expect(STRIP_PROMPT).toMatch(/never complete|do not guess|never guess/i)
    expect(STRIP_PROMPT).toMatch(/null/)
  })
})
