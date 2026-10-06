import { describe, it, expect } from 'vitest'
import { scoreStrip, summarise } from './strip-eval'

const truth = { file: 'dolo.jpg', brand: 'Dolo 650', salts: [{ name: 'paracetamol', mg: 650 }] }
const printed = (brandName, composition) => ({ brandName, composition })

describe('scoreStrip', () => {
  it('scores a perfect read', () => {
    const s = scoreStrip(truth, printed('DOLO-650', [{ salt: 'Paracetamol IP', strength: 650, unit: 'mg' }]), { outcome: 'verified' })
    expect(s).toEqual({ file: 'dolo.jpg', readable: true, brandRead: true, compositionRead: true, outcome: 'verified' })
  })
  it('scores a wrong strength as a composition miss but a brand hit', () => {
    const s = scoreStrip(truth, printed('Dolo 650', [{ salt: 'Paracetamol', strength: 500, unit: 'mg' }]), { outcome: 'mismatch' })
    expect(s).toMatchObject({ brandRead: true, compositionRead: false })
  })
  it('scores a missing salt and an empty read', () => {
    expect(scoreStrip(truth, printed('Dolo 650', []), { outcome: 'database_only' }).compositionRead).toBe(false)
    const empty = scoreStrip(truth, printed(null, []), { outcome: 'unreadable' })
    expect(empty).toMatchObject({ readable: false, brandRead: false, compositionRead: false })
  })
  it('does not count an unreadable printed strength as a correct composition', () => {
    const s = scoreStrip(truth, printed('Dolo 650', [{ salt: 'Paracetamol', strength: null, unit: null }]), { outcome: 'database_only' })
    expect(s.compositionRead).toBe(false)
  })
  it('still scores a salt-only truth (no strength printed on the strip) as read', () => {
    const t = { file: 'p.jpg', brand: 'Pyridium', salts: [{ name: 'phenazopyridine', mg: null }] }
    expect(scoreStrip(t, printed('Pyridium', [{ salt: 'Phenazopyridine Hydrochloride', strength: null, unit: null }]), { outcome: 'database_only' }).compositionRead).toBe(true)
  })
  it('accepts a unit-converted match', () => {
    const t = { file: 'x.jpg', brand: 'X', salts: [{ name: 'paracetamol', mg: 650 }] }
    expect(scoreStrip(t, printed('X', [{ salt: 'Paracetamol', strength: 0.65, unit: 'g' }]), { outcome: 'verified' }).compositionRead).toBe(true)
  })
})

describe('summarise', () => {
  it('computes rates and an outcome table', () => {
    const scores = [
      { file: 'a', readable: true, brandRead: true, compositionRead: true, outcome: 'verified' },
      { file: 'b', readable: true, brandRead: true, compositionRead: false, outcome: 'mismatch' },
      { file: 'c', readable: false, brandRead: false, compositionRead: false, outcome: 'unreadable' },
      { file: 'd', readable: true, brandRead: false, compositionRead: true, outcome: 'printed_only' },
    ]
    const s = summarise(scores)
    expect(s.total).toBe(4)
    expect(s.outcomes).toEqual({ verified: 1, mismatch: 1, unreadable: 1, printed_only: 1 })
    expect(s.rates).toEqual({ readable: 0.75, brandRead: 0.5, compositionRead: 0.5, verified: 0.25 })
  })
  it('returns zero rates for no photos', () => {
    expect(summarise([]).rates).toEqual({ readable: 0, brandRead: 0, compositionRead: 0, verified: 0 })
  })
})
