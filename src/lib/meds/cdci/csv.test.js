import { describe, it, expect } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('writes a header and one line per row in column order', () => {
    expect(toCsv([{ a: 1, b: 'x' }, { a: 2, b: 'y' }], ['b', 'a'])).toBe('b,a\nx,1\ny,2\n')
  })

  it('writes null and undefined as empty unquoted fields', () => {
    expect(toCsv([{ a: null, b: undefined }], ['a', 'b'])).toBe('a,b\n,\n')
  })

  it('quotes fields containing commas, quotes or newlines', () => {
    expect(toCsv([{ a: 'x, y', b: 'say "hi"', c: 'l1\nl2' }], ['a', 'b', 'c'])).toBe(
      'a,b,c\n"x, y","say ""hi""","l1\nl2"\n'
    )
  })

  it('keeps numbers, including zero, as text', () => {
    expect(toCsv([{ a: 0, b: 0.05 }], ['a', 'b'])).toBe('a,b\n0,0.05\n')
  })
})
