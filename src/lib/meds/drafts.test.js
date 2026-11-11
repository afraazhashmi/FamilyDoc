import { describe, it, expect } from 'vitest'
import {
  draftFromBrand, draftFromSalt, addSaltToDraft, draftUnresolved, draftFromScan, draftToPayload,
  describeFrequency, describeDifference, cleanDefaults, badgeForRow, reminderTimesFor, describeSalts,
  FREQUENCY_OPTIONS, frequencyLabel, slotsToCode, optionForCode, slotsFromCode, plainDosage,
} from './drafts'

describe('plainDosage (free text read from a prescription)', () => {
  it('replaces dosing abbreviations with words', () => {
    expect(plainDosage('100mg - 1 tab BID')).toBe('100mg - 1 tab twice a day')
    expect(plainDosage('50 mg - 2 tabs TID')).toBe('50 mg - 2 tabs 3 times a day')
    expect(plainDosage('50mg - 1 tab QD')).toBe('50mg - 1 tab once a day')
    expect(plainDosage('1 tab tds')).toBe('1 tab 3 times a day')
    expect(plainDosage('2 puffs QID')).toBe('2 puffs 4 times a day')
    expect(plainDosage('1 tab HS')).toBe('1 tab at bedtime')
    expect(plainDosage('1 tab SOS')).toBe('1 tab only when needed')
    expect(plainDosage('1 tab PRN')).toBe('1 tab only when needed')
  })

  it('capitalises when the abbreviation starts the text', () => {
    expect(plainDosage('BD')).toBe('Twice a day')
  })

  it('leaves OD alone, because on an eye drop it means the right eye', () => {
    expect(plainDosage('1 drop OD')).toBe('1 drop OD')
  })

  it('does not touch words that merely contain the letters', () => {
    expect(plainDosage('Hot sosigs 10 mg')).toBe('Hot sosigs 10 mg')
    expect(plainDosage('bidirectional, 5 mg')).toBe('bidirectional, 5 mg')
  })

  it('passes empty and odd input through', () => {
    expect(plainDosage('')).toBe('')
    expect(plainDosage(null)).toBe('')
    expect(plainDosage(undefined)).toBe('')
    expect(plainDosage('500 mg after food')).toBe('500 mg after food')
  })
})

const doloBrand = { id: 'b1', name: 'Dolo 650', salts: [{ saltId: 's-para', name: 'paracetamol', strengthMg: 650 }] }
const printed = { brandName: 'Dolo 650', composition: [{ salt: 'Paracetamol IP', strength: 650, unit: 'mg' }] }
const usable = [{ saltId: 's-para', name: 'paracetamol', strengthMg: 500, maxDailyMg: 3000 }]
const scan = (over, p = printed) => ({
  printed: p,
  verification: {
    outcome: 'verified', brand: doloBrand, viaCandidate: false, printedSalts: [], usableSalts: usable,
    excludedSalts: [], differences: [], reason: null, ...over,
  },
})

describe('typed drafts', () => {
  it('builds a brand draft from a suggestion', () => {
    const d = draftFromBrand({ kind: 'brand', id: 'b1', label: 'Dolo 650', detail: 'paracetamol 650 mg · Micro Labs' }, 'd1')
    expect(d).toMatchObject({ localId: 'd1', rawName: 'Dolo 650', resolution: 'brand', brandId: 'b1', entrySource: 'manual', badge: 'brand' })
    expect(d.compositionText).toBe('paracetamol 650 mg · Micro Labs')
  })

  it('builds a generic salt draft and rejects a bad strength', () => {
    const d = draftFromSalt({ kind: 'salt', id: 's1', label: 'paracetamol' }, 500, 'd2')
    expect(d).toMatchObject({ rawName: 'paracetamol 500 mg', resolution: 'user_confirmed', brandId: null, badge: 'generic' })
    expect(d.customComposition).toEqual([{ salt_id: 's1', strength_mg: 500, unit: 'mg' }])
    for (const bad of [0, -1, NaN, '5', null, 100000]) {
      expect(() => draftFromSalt({ kind: 'salt', id: 's1', label: 'x' }, bad, 'd')).toThrow('Enter a strength in mg')
    }
  })

  it('adds a second ingredient to a generic draft but not a repeat', () => {
    const d = draftFromSalt({ kind: 'salt', id: 's1', label: 'paracetamol' }, 500, 'd2')
    const two = addSaltToDraft(d, { kind: 'salt', id: 's2', label: 'ibuprofen' }, 400)
    expect(two.rawName).toBe('paracetamol 500 mg + ibuprofen 400 mg')
    expect(two.customComposition).toHaveLength(2)
    expect(() => addSaltToDraft(two, { kind: 'salt', id: 's2', label: 'ibuprofen' }, 100)).toThrow('already added')
    expect(() => addSaltToDraft(draftFromBrand({ id: 'b', label: 'X', detail: '' }, 'd'), { id: 's', label: 'y' }, 5)).toThrow()
  })

  it('builds an unresolved draft from text and refuses blank text', () => {
    const d = draftUnresolved('  squiggle  ', 'd3')
    expect(d).toMatchObject({ rawName: 'squiggle', resolution: 'unresolved', badge: 'unresolved', brandId: null })
    expect(() => draftUnresolved('   ', 'd')).toThrow()
  })
})

describe('draftFromScan', () => {
  it('builds a verified brand draft and records the outcome', () => {
    const d = draftFromScan(scan({}), { localId: 'd4' })
    expect(d).toMatchObject({ rawName: 'Dolo 650', resolution: 'brand', brandId: 'b1', entrySource: 'strip', badge: 'verified' })
    expect(d.compositionText).toBe('paracetamol 650 mg')
    expect(d.verification.outcome).toBe('verified')
  })

  it('marks a database_only draft and a fuzzy match', () => {
    const d = draftFromScan(scan({ outcome: 'database_only', viaCandidate: true }), { localId: 'd' })
    expect(d.badge).toBe('database_only')
    expect(d.notes[0]).toMatch(/closest brand/i)
  })

  it('defaults a mismatch to the database version, as user_confirmed', () => {
    const d = draftFromScan(scan({ outcome: 'mismatch' }), { localId: 'd' })
    expect(d).toMatchObject({ resolution: 'user_confirmed', brandId: 'b1', badge: 'user_chose_database' })
  })

  it('lets the user choose the printed version of a mismatch', () => {
    const d = draftFromScan(scan({ outcome: 'mismatch' }), { choice: 'printed', localId: 'd' })
    // The printed side contradicted the catalogue, so it stays at strip-printed trust.
    expect(d).toMatchObject({ resolution: 'strip_printed', brandId: null, badge: 'user_chose_printed' })
    expect(d.customComposition).toEqual([{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }])
  })

  it('refuses the printed version when some printed salts are unknown', () => {
    expect(() => draftFromScan(scan({ outcome: 'mismatch', excludedSalts: ['mysterium'] }), { choice: 'printed', localId: 'd' }))
      .toThrow('cannot be used')
  })

  it('builds a printed_only draft and lists left-out salts', () => {
    const d = draftFromScan(scan({ outcome: 'printed_only', brand: null, excludedSalts: ['mysterium'] },
      { brandName: 'Newbrand', composition: [] }), { localId: 'd' })
    expect(d).toMatchObject({ rawName: 'Newbrand', resolution: 'strip_printed', brandId: null, badge: 'printed_only' })
    expect(d.customComposition).toEqual([{ salt_id: 's-para', strength_mg: 500, unit: 'mg' }])
    expect(d.notes[0]).toContain('mysterium')
  })

  it('falls back to the composition as a name when no brand was read', () => {
    const d = draftFromScan(scan({ outcome: 'printed_only', brand: null }, { brandName: null, composition: [] }), { localId: 'd' })
    expect(d.rawName).toBe('paracetamol 500 mg')
  })

  it('returns null for an unreadable strip', () => {
    expect(draftFromScan(scan({ outcome: 'unreadable', brand: null }), { localId: 'd' })).toBeNull()
  })
})

describe('draftToPayload', () => {
  it('sends only what the server needs and omits blanks', () => {
    const d = { ...draftFromBrand({ kind: 'brand', id: 'b1', label: 'Dolo 650', detail: '' }, 'd'), doseText: ' 1 tablet ', frequencyCode: 'BD', foodRelation: '' }
    expect(draftToPayload(d)).toEqual({
      raw_name: 'Dolo 650', resolution: 'brand', entry_source: 'manual', brand_id: 'b1',
      dose_text: '1 tablet', frequency_code: 'BD',
    })
  })
  it('carries composition and verification, never trust fields', () => {
    const d = draftFromScan(scan({ outcome: 'printed_only', brand: null }, { brandName: 'N', composition: [] }), { localId: 'd' })
    const p = draftToPayload(d)
    expect(p.custom_composition).toHaveLength(1)
    expect(p.verification.outcome).toBe('printed_only')
    expect(p).not.toHaveProperty('resolution_source')
    expect(p).not.toHaveProperty('resolution_confidence')
  })
})

describe('describeFrequency', () => {
  it('describes valid codes', () => {
    expect(describeFrequency('BD')).toEqual({ ok: true, text: 'morning + night' })
    expect(describeFrequency('SOS')).toEqual({ ok: true, text: 'as needed' })
    expect(describeFrequency('HS')).toEqual({ ok: true, text: 'at bedtime' })
  })
  it('treats blank as fine and nonsense as not ok', () => {
    expect(describeFrequency('')).toEqual({ ok: true, text: '' })
    expect(describeFrequency('whenever').ok).toBe(false)
  })
})

describe('describeDifference', () => {
  it('words each kind of difference', () => {
    expect(describeDifference({ name: 'ibuprofen', kind: 'extra', printedMg: 400, dbMg: null })).toMatch(/strip.*not in.*database/i)
    expect(describeDifference({ name: 'paracetamol', kind: 'missing', printedMg: null, dbMg: 650 })).toMatch(/database.*not.*strip/i)
    expect(describeDifference({ name: 'paracetamol', kind: 'strength', printedMg: 500, dbMg: 650 })).toMatch(/500 mg.*650 mg/)
  })
})

describe('cleanDefaults', () => {
  it('keeps filled fields, parses the duration and drops blanks', () => {
    expect(cleanDefaults({ start_date: '2026-10-07', duration_days: '5', prescribed_by: ' Dr Rao ' }))
      .toEqual({ start_date: '2026-10-07', duration_days: 5, prescribed_by: 'Dr Rao' })
    expect(cleanDefaults({ start_date: '', duration_days: '', prescribed_by: '' })).toEqual({})
    expect(cleanDefaults({ duration_days: 'abc' })).toEqual({})
  })
})

describe('plain-language frequency', () => {
  it('offers choices a family member understands, with no medical abbreviations', () => {
    const labels = FREQUENCY_OPTIONS.map(o => o.label).join(' | ')
    expect(labels).not.toMatch(/\b(OD|BD|TDS|QID|HS|SOS|PRN)\b/i)
    expect(FREQUENCY_OPTIONS.map(o => o.value)).toEqual(['', 'OD', 'BD', 'TDS', 'QID', 'HS', 'SOS', 'custom'])
    expect(FREQUENCY_OPTIONS.find(o => o.value === 'BD').label).toBe('Twice a day (morning and night)')
  })

  it('turns any stored code into words, never an abbreviation', () => {
    expect(frequencyLabel('OD')).toBe('Once a day')
    expect(frequencyLabel('bd')).toBe('Twice a day')
    expect(frequencyLabel('TDS')).toBe('3 times a day')
    expect(frequencyLabel('QID')).toBe('4 times a day')
    expect(frequencyLabel('HS')).toBe('At bedtime')
    expect(frequencyLabel('SOS')).toBe('Only when needed')
    expect(frequencyLabel('1-0-1')).toBe('Morning and night')
    expect(frequencyLabel('1-1-1-1')).toBe('Morning, afternoon, evening and night')
    expect(frequencyLabel('0-0-1')).toBe('Night')
    expect(frequencyLabel('')).toBe('')
    expect(frequencyLabel(null)).toBe('')
    expect(frequencyLabel('whenever')).toBe('whenever')
  })

  it('builds a code from ticked times of day and reads it back', () => {
    expect(slotsToCode(['morning', 'night'])).toBe('1-0-0-1')
    expect(slotsToCode(['night', 'morning'])).toBe('1-0-0-1')
    expect(slotsToCode(['afternoon'])).toBe('0-1-0-0')
    expect(slotsToCode([])).toBe('')
    expect(frequencyLabel(slotsToCode(['morning', 'evening']))).toBe('Morning and evening')
  })

  it('picks the matching choice for a stored code, or "choose the times" for anything else', () => {
    expect(optionForCode('')).toBe('')
    expect(optionForCode('BD')).toBe('BD')
    expect(optionForCode('tds')).toBe('TDS')
    expect(optionForCode('1-0-1')).toBe('custom')
    expect(optionForCode('1-0-0-1')).toBe('custom')
  })

  it('recovers the ticked times from a stored code', () => {
    expect(slotsFromCode('1-0-0-1')).toEqual(['morning', 'night'])
    expect(slotsFromCode('1-0-1')).toEqual(['morning', 'night'])
    expect(slotsFromCode('BD')).toEqual([])
    expect(slotsFromCode('')).toEqual([])
  })
})

describe('describeSalts', () => {
  it('lists each ingredient with its strength so a confirm shows what was matched', () => {
    expect(describeSalts([{ name: 'paracetamol', strengthMg: 650 }, { name: 'ibuprofen', strengthMg: null }]))
      .toBe('paracetamol 650 mg + ibuprofen')
    expect(describeSalts([])).toBe('')
    expect(describeSalts(undefined)).toBe('')
  })
})

describe('badgeForRow', () => {
  it('derives a badge from how the saved row was resolved', () => {
    expect(badgeForRow({ resolution_source: 'unresolved' })).toBe('unresolved')
    expect(badgeForRow({ resolution_source: 'strip_printed' })).toBe('printed_only')
    expect(badgeForRow({ resolution_source: 'user_confirmed', brand_id: 'b1' })).toBe('user_chose_database')
    expect(badgeForRow({ resolution_source: 'user_confirmed', brand_id: null })).toBe('generic')
    expect(badgeForRow({ resolution_source: 'cdci', verification: { outcome: 'verified' } })).toBe('verified')
    expect(badgeForRow({ resolution_source: 'cdci', verification: null })).toBe('brand')
  })
})

describe('reminderTimesFor', () => {
  it('returns the distinct scheduled times for one medicine in order', () => {
    const schedule = { doses: [
      { medId: 'm1', time: '08:00' }, { medId: 'm2', time: '08:30' }, { medId: 'm1', time: '20:00' }, { medId: 'm1', time: '08:00' },
    ] }
    expect(reminderTimesFor('m1', schedule)).toEqual(['08:00', '20:00'])
    expect(reminderTimesFor('m9', schedule)).toEqual([])
    expect(reminderTimesFor('m1', null)).toEqual([])
  })
})
