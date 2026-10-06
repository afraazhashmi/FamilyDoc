import { describe, it, expect } from 'vitest'
import { canonicalSaltName } from './salt-names'

describe('canonicalSaltName', () => {
  it('maps CDCI names onto the names the interaction rules use', () => {
    expect(canonicalSaltName('acetaminophen')).toBe('paracetamol')
    expect(canonicalSaltName('cholecalciferol')).toBe('vitamin d3')
    expect(canonicalSaltName('ferrous sulfate')).toBe('ferrous sulphate')
  })

  it('strips counter-ion words', () => {
    expect(canonicalSaltName('pantoprazole sodium')).toBe('pantoprazole')
    expect(canonicalSaltName('metformin hydrochloride')).toBe('metformin')
    expect(canonicalSaltName('diclofenac sodium')).toBe('diclofenac')
    expect(canonicalSaltName('metoprolol tartrate')).toBe('metoprolol')
    expect(canonicalSaltName('levocetirizine dihydrochloride')).toBe('levocetirizine')
  })

  it('strips several trailing words', () => {
    expect(canonicalSaltName('levothyroxine sodium anhydrous')).toBe('levothyroxine')
  })

  it('applies an alias after stripping', () => {
    expect(canonicalSaltName('clavulanate potassium')).toBe('clavulanic acid')
  })

  it('leaves names that merely contain a salt-like word', () => {
    expect(canonicalSaltName('calcium carbonate')).toBe('calcium carbonate')
    expect(canonicalSaltName('potassium chloride')).toBe('potassium chloride')
    expect(canonicalSaltName('sodium bicarbonate')).toBe('sodium bicarbonate')
  })

  it('never strips a name down to nothing', () => {
    expect(canonicalSaltName('sodium')).toBe('sodium')
  })

  it('keeps distinct drugs distinct', () => {
    expect(canonicalSaltName('esomeprazole')).toBe('esomeprazole')
    expect(canonicalSaltName('levocetirizine')).toBe('levocetirizine')
    expect(canonicalSaltName('cetirizine hydrochloride')).toBe('cetirizine')
  })

  it('normalises case and whitespace', () => {
    expect(canonicalSaltName('  Pantoprazole   SODIUM ')).toBe('pantoprazole')
    expect(canonicalSaltName(undefined)).toBe('')
  })
})
