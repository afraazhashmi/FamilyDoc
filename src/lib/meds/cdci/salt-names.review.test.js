import { describe, it, expect } from 'vitest'
import { canonicalSaltName } from './salt-names'

// Regression tests from the CDCI review (findings I2, I3).

describe('synonyms of curated salts', () => {
  it('maps CDCI spellings onto the curated salt so its ceiling and rules apply', () => {
    expect(canonicalSaltName('serrapeptase')).toBe('serratiopeptidase')
    expect(canonicalSaltName('prednisolone acetate')).toBe('prednisolone')
    expect(canonicalSaltName('diclofenac diethylammonium')).toBe('diclofenac')
  })

  it('merges the valproate family so a duplicate is detected', () => {
    expect(canonicalSaltName('valproic acid')).toBe('valproate')
    expect(canonicalSaltName('magnesium valproate')).toBe('valproate')
    expect(canonicalSaltName('valproate sodium')).toBe('valproate')
  })
})

describe('salt variants of one moiety', () => {
  it('strips hyclate, tromethamine and micronized', () => {
    expect(canonicalSaltName('doxycycline hyclate')).toBe('doxycycline')
    expect(canonicalSaltName('ketorolac tromethamine')).toBe('ketorolac')
    expect(canonicalSaltName('fenofibrate micronized')).toBe('fenofibrate')
  })

  it('aliases the sulfate, ester and carbonate forms that must not be stripped generically', () => {
    expect(canonicalSaltName('terbutaline sulfate')).toBe('terbutaline')
    expect(canonicalSaltName('amikacin sulfate')).toBe('amikacin')
    expect(canonicalSaltName('hydroxychloroquine sulfate')).toBe('hydroxychloroquine')
    expect(canonicalSaltName('methylprednisolone acetate')).toBe('methylprednisolone')
    expect(canonicalSaltName('estradiol valerate')).toBe('estradiol')
    expect(canonicalSaltName('tenofovir disoproxil')).toBe('tenofovir')
    expect(canonicalSaltName('sevelamer carbonate')).toBe('sevelamer')
  })
})

describe('words that are part of the drug name', () => {
  it('never strips a counter-ion word down to a bare cation or prefix', () => {
    expect(canonicalSaltName('ferrous fumarate')).toBe('ferrous fumarate')
    expect(canonicalSaltName('dimethyl fumarate')).toBe('dimethyl fumarate')
    expect(canonicalSaltName('lithium succinate')).toBe('lithium succinate')
    expect(canonicalSaltName('chloral hydrate')).toBe('chloral hydrate')
  })

  it('still strips counter-ions from ordinary drug names', () => {
    expect(canonicalSaltName('metoprolol succinate')).toBe('metoprolol')
    expect(canonicalSaltName('amlodipine besylate')).toBe('amlodipine')
  })
})
