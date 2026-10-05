import { describe, it, expect } from 'vitest'
import { parseTsv } from './tsv'

describe('parseTsv', () => {
  it('maps each row onto the header names', () => {
    const rows = parseTsv('Identifier\tBrand Name\n1\tDolo 650 mg oral tablet\n2\tCombiflam\n')
    expect(rows).toEqual([
      { Identifier: '1', 'Brand Name': 'Dolo 650 mg oral tablet' },
      { Identifier: '2', 'Brand Name': 'Combiflam' },
    ])
  })

  it('handles CRLF line endings and a byte-order mark', () => {
    const rows = parseTsv('﻿Identifier\tName\r\n7\tCarbimazole\r\n')
    expect(rows).toEqual([{ Identifier: '7', Name: 'Carbimazole' }])
  })

  it('tolerates a trailing tab and rows shorter than the header', () => {
    const rows = parseTsv('A\tB\tC\n1\tx\t\t\n2\n')
    expect(rows).toEqual([
      { A: '1', B: 'x', C: '' },
      { A: '2', B: '', C: '' },
    ])
  })

  it('ignores blank lines and returns an empty list for empty input', () => {
    expect(parseTsv('A\tB\n\n1\t2\n\n')).toEqual([{ A: '1', B: '2' }])
    expect(parseTsv('')).toEqual([])
    expect(parseTsv(null)).toEqual([])
  })

  it('does not treat quotes specially', () => {
    expect(parseTsv('A\n"quoted"\n')).toEqual([{ A: '"quoted"' }])
  })
})
