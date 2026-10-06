import { isActive } from './meds/engine-input'

/**
 * Small pure helpers behind the redesigned screens: how a person's status reads, what needs
 * attention, and how the day's doses are grouped. No I/O, no clock (dates arrive as arguments).
 */

// ── Time of day ──────────────────────────────────────────────────────────────

export const PERIODS = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
  { key: 'night', label: 'Night' },
]

export function periodOf(time) {
  const hour = Number(String(time).split(':')[0])
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 21) return 'evening'
  return 'night'
}

/** Doses grouped Morning → Night, each group sorted by time; periods with no dose are left out. */
export function groupDosesByPeriod(doses) {
  const list = Array.isArray(doses) ? doses : []
  return PERIODS
    .map(p => ({
      ...p,
      // Same time of day: by name, so the timetable reads the same way every time.
      doses: list
        .filter(d => periodOf(d.time) === p.key)
        .sort((a, b) => a.time.localeCompare(b.time) || String(a.medication).localeCompare(String(b.medication))),
    }))
    .filter(g => g.doses.length > 0)
}

// ── What needs attention ─────────────────────────────────────────────────────

const SEVERITY_LEVEL = { major: 'alert', moderate: 'warn', minor: 'note' }
const LEVEL_RANK = { alert: 3, warn: 2, note: 1, none: 0 }

function names(list) {
  if (list.length <= 1) return list.join('')
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

const plural = (n, one, many) => (n === 1 ? one : many)

/**
 * Turns the engine's findings into one calm summary. Wording only ever suggests asking a
 * doctor or pharmacist; it never tells anyone to stop, start or change a medicine.
 */
export function attentionSummary({ findings = [], notCounted = [] }) {
  const real = findings.filter(f => f.type !== 'unverified_input')
  const items = real
    .map(f => {
      const level = SEVERITY_LEVEL[f.severity] ?? 'note'
      if (f.type === 'duplicate_salt') {
        const verb = f.medications.length === 2 ? 'both' : 'all'
        return {
          id: `${f.type}-${f.salts.join('-')}`, level, severity: f.severity,
          title: `${names(f.medications)} ${verb} contain ${names(f.salts)}`,
          detail: 'Ask your doctor or pharmacist whether they are fine to take together.',
        }
      }
      return {
        id: `${f.type}-${f.salts.join('-')}`, level, severity: f.severity,
        title: `${names(f.medications)} may interact`,
        detail: f.advice || 'Ask your doctor or pharmacist.',
      }
    })
    .sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level])

  const checkCount = items.length
  const notes = []

  const pending = notCounted.filter(n => n.reason === 'pending').length
  if (pending > 0) {
    notes.push({
      id: 'pending', level: 'note',
      title: `${pending} ${plural(pending, 'medicine is', 'medicines are')} waiting for you to confirm`,
      detail: 'Confirm them so they are included in the checks.',
    })
  }
  const incomplete = findings.some(f => f.type === 'unverified_input') ||
    notCounted.some(n => n.reason === 'unresolved' || n.reason === 'partial')
  if (incomplete) {
    notes.push({
      id: 'incomplete', level: 'note',
      title: 'Some medicines could not be fully checked',
      detail: 'We could not identify every ingredient, so those were left out of the checks.',
    })
  }

  const all = [...items, ...notes]
  const level = all.reduce((top, i) => (LEVEL_RANK[i.level] > LEVEL_RANK[top] ? i.level : top), 'none')
  const headline = checkCount > 0
    ? `${checkCount} ${plural(checkCount, 'thing', 'things')} to check with your doctor`
    : notes.length > 0 ? 'A few things to finish' : 'Nothing to flag'

  return { level, headline, items: all }
}

// ── People overview ──────────────────────────────────────────────────────────

/** Per-person counts and a one-line status ('2 medicines · 1 to confirm · 3 documents'). */
export function summarisePeople(patients, meds, docs, today) {
  const out = {}
  for (const p of patients) {
    const mine = meds.filter(m => m.patient_id === p.id)
    const active = mine.filter(m => isActive(m, today)).length
    const pending = mine.filter(m => m.status === 'pending').length
    const documents = docs.filter(d => d.patient_id === p.id).length

    const parts = []
    if (active > 0) parts.push(`${active} ${plural(active, 'medicine', 'medicines')}`)
    if (pending > 0) parts.push(`${pending} to confirm`)
    if (documents > 0) parts.push(`${documents} ${plural(documents, 'document', 'documents')}`)

    out[p.id] = { active, pending, documents, line: parts.length ? parts.join(' · ') : 'Nothing added yet' }
  }
  return out
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** '2026-10-12' → '12 Oct 2026'. Built from the text, so no time zone can move the day. */
export function friendlyDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''))
  if (!m) return ''
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`
}

// ── How well a medicine is known ─────────────────────────────────────────────

const BADGES = {
  verified: { tone: 'good', icon: 'check', label: 'Checked against the strip' },
  brand: { tone: 'good', icon: 'check', label: 'From the official medicine list' },
  database_only: { tone: 'info', icon: 'info', label: 'From the medicine list, strip not checked' },
  generic: { tone: 'info', icon: 'info', label: 'Ingredient only' },
  user_chose_database: { tone: 'info', icon: 'info', label: 'Medicine list version chosen' },
  printed_only: { tone: 'warn', icon: 'alert', label: 'Read from the strip only, not checked' },
  user_chose_printed: { tone: 'warn', icon: 'alert', label: 'Strip version chosen, not checked' },
  unresolved: { tone: 'neutral', icon: 'info', label: 'Not identified, left out of checks' },
}

/** Plain words for how a medicine's contents are known (never the internal names). Colour is paired with an icon. */
export function verificationBadge(kind) {
  return BADGES[kind] ?? BADGES.unresolved
}

// ── Avatars ──────────────────────────────────────────────────────────────────

export function initialsOf(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  return words.slice(0, 2).map(w => w[0].toUpperCase()).join('')
}

/** A stable colour slot (0-5) for a name, so a person keeps the same avatar everywhere. */
export function avatarToneIndex(name) {
  return [...String(name ?? '')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 6
}
