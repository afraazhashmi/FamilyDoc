import { describe, it, expect } from 'vitest'
import {
  periodOf, groupDosesByPeriod, attentionSummary, summarisePeople, initialsOf, avatarToneIndex, verificationBadge, friendlyDate,
} from './ui-helpers'

describe('periodOf', () => {
  it('buckets a clock time into a time of day', () => {
    expect(periodOf('06:30')).toBe('morning')
    expect(periodOf('11:59')).toBe('morning')
    expect(periodOf('12:00')).toBe('afternoon')
    expect(periodOf('16:59')).toBe('afternoon')
    expect(periodOf('17:00')).toBe('evening')
    expect(periodOf('20:30')).toBe('evening')
    expect(periodOf('21:00')).toBe('night')
    expect(periodOf('00:30')).toBe('night')
  })
})

describe('groupDosesByPeriod', () => {
  it('groups doses by time of day in order and leaves out empty periods', () => {
    const doses = [
      { medId: 'a', medication: 'Dolo', time: '20:00' },
      { medId: 'b', medication: 'Pan', time: '08:00' },
      { medId: 'a', medication: 'Dolo', time: '08:00' },
    ]
    const groups = groupDosesByPeriod(doses)
    expect(groups.map(g => g.key)).toEqual(['morning', 'evening'])
    expect(groups[0].label).toBe('Morning')
    expect(groups[0].doses.map(d => d.medication)).toEqual(['Dolo', 'Pan'])
  })
  it('copes with no doses', () => {
    expect(groupDosesByPeriod([])).toEqual([])
    expect(groupDosesByPeriod(undefined)).toEqual([])
  })
})

describe('attentionSummary', () => {
  const dup = { type: 'duplicate_salt', severity: 'moderate', salts: ['paracetamol'], medications: ['Dolo 650', 'Combiflam'], advice: 'x', confidence: 1 }
  const inter = { type: 'interaction', severity: 'major', salts: ['a', 'b'], medications: ['A', 'B'], advice: 'Discuss with your doctor.', confidence: 1 }
  const note = { type: 'unverified_input', severity: 'info', salts: [], medications: ['X'], advice: '', confidence: 1 }

  it('is calm when there is nothing to flag', () => {
    expect(attentionSummary({ findings: [], notCounted: [] })).toMatchObject({ level: 'none', items: [] })
  })

  it('words a repeated ingredient in plain language without telling anyone to stop a medicine', () => {
    const s = attentionSummary({ findings: [dup], notCounted: [] })
    expect(s.level).toBe('warn')
    expect(s.items[0].title).toBe('Dolo 650 and Combiflam both contain paracetamol')
    expect(s.items[0].detail).toMatch(/doctor or pharmacist/i)
    expect(JSON.stringify(s)).not.toMatch(/\bstop taking\b|\bdo not take\b/i)
  })

  it('takes the highest severity and counts the things to check', () => {
    const s = attentionSummary({ findings: [dup, inter], notCounted: [] })
    expect(s.level).toBe('alert')
    expect(s.headline).toBe('2 things to check with your doctor')
    expect(attentionSummary({ findings: [dup], notCounted: [] }).headline).toBe('1 thing to check with your doctor')
  })

  it('mentions medicines waiting for confirmation and ones that could not be fully checked', () => {
    const s = attentionSummary({
      findings: [note],
      notCounted: [{ id: 'm1', name: 'Pan', reason: 'pending' }, { id: 'm2', name: 'Zed', reason: 'unresolved' }],
    })
    expect(s.level).toBe('note')
    const titles = s.items.map(i => i.title).join(' | ')
    expect(titles).toMatch(/1 medicine is waiting for you to confirm/)
    expect(titles).toMatch(/could not be fully checked/i)
  })
})

describe('summarisePeople', () => {
  const patients = [{ id: 'p1' }, { id: 'p2' }]
  const meds = [
    { patient_id: 'p1', status: 'active', start_date: '2026-10-01', end_date: null },
    { patient_id: 'p1', status: 'active', start_date: '2026-10-01', end_date: '2026-10-06' }, // ended
    { patient_id: 'p1', status: 'pending', start_date: '2026-10-01', end_date: null },
    { patient_id: 'p1', status: 'pending', start_date: '2026-10-01', end_date: null },
  ]
  const docs = [{ patient_id: 'p1' }, { patient_id: 'p1' }, { patient_id: 'p1' }]

  it('counts what is being taken now, what awaits confirmation and documents, per person', () => {
    const s = summarisePeople(patients, meds, docs, '2026-10-07')
    expect(s.p1).toMatchObject({ active: 1, pending: 2, documents: 3 })
    expect(s.p1.line).toBe('1 medicine · 2 to confirm · 3 documents')
  })

  it('has a friendly line for a person with nothing yet', () => {
    expect(summarisePeople(patients, meds, docs, '2026-10-07').p2.line).toBe('Nothing added yet')
  })

  it('pluralises', () => {
    const two = summarisePeople([{ id: 'p' }], [
      { patient_id: 'p', status: 'active', start_date: '2026-10-01', end_date: null },
      { patient_id: 'p', status: 'active', start_date: '2026-10-01', end_date: null },
    ], [{ patient_id: 'p' }], '2026-10-07')
    expect(two.p.line).toBe('2 medicines · 1 document')
  })
})

describe('friendlyDate', () => {
  it('writes a stored date the way people say it, without shifting the day', () => {
    expect(friendlyDate('2026-10-12')).toBe('12 Oct 2026')
    expect(friendlyDate('2026-01-01')).toBe('1 Jan 2026')
    expect(friendlyDate('2026-12-31')).toBe('31 Dec 2026')
  })
  it('returns an empty string for nothing or for something that is not a date', () => {
    expect(friendlyDate(null)).toBe('')
    expect(friendlyDate('soon')).toBe('')
  })
})

describe('verificationBadge', () => {
  const KINDS = ['verified', 'database_only', 'brand', 'printed_only', 'generic', 'user_chose_database', 'user_chose_printed', 'unresolved']

  it('has a plain-words label, a tone and an icon for every way a medicine can be known', () => {
    for (const kind of KINDS) {
      const b = verificationBadge(kind)
      expect(b.label.length).toBeGreaterThan(3)
      expect(['good', 'info', 'warn', 'neutral']).toContain(b.tone)
      expect(b.icon).toBeTruthy()
    }
  })

  it('never shows internal jargon to a family member', () => {
    for (const kind of KINDS) expect(verificationBadge(kind).label).not.toMatch(/database|strip_printed|cdci|resolved/i)
  })

  it('shows a green tick only where the medicine was actually checked, and a warning where it was not', () => {
    expect(verificationBadge('verified').tone).toBe('good')
    expect(verificationBadge('printed_only').tone).toBe('warn')
    expect(verificationBadge('unresolved').tone).toBe('neutral')
  })

  it('falls back safely for an unknown kind', () => {
    expect(verificationBadge('something-new').tone).toBe('neutral')
  })
})

describe('avatars', () => {
  it('takes up to two initials', () => {
    expect(initialsOf('Ayesha Khan')).toBe('AK')
    expect(initialsOf('afraaz')).toBe('A')
    expect(initialsOf('  ')).toBe('?')
    expect(initialsOf(null)).toBe('?')
  })
  it('picks a stable colour for a name', () => {
    expect(avatarToneIndex('Ayesha')).toBe(avatarToneIndex('Ayesha'))
    expect(avatarToneIndex('Ayesha')).toBeGreaterThanOrEqual(0)
    expect(avatarToneIndex('Ayesha')).toBeLessThan(6)
  })
})
