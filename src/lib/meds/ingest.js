import { resolveBrand } from './salt-resolver'
import { parseFrequency } from './frequency'

/**
 * Turns the medicines OCR found on a prescription into `pending` suggestions.
 * Prescriptions are not trusted as a source of truth (handwriting), so these
 * rows never count in a check until the user confirms them. Resolution here is
 * database-only; a name that is not an exact or strong match stays unresolved.
 */

const FOOD = new Set(['before', 'after', 'with'])
const MAX_ROWS = 30

export async function buildPendingRows(medications, { deps, base, docDate }) {
  const list = Array.isArray(medications) ? medications.slice(0, MAX_ROWS) : []
  const rows = []

  for (const med of list) {
    const name = typeof med?.name === 'string' ? med.name.trim() : ''
    if (!name || name.length > 200) continue

    const resolution = await resolveBrand(name, deps)
    const resolved = resolution.status === 'resolved'
    const freq = parseFrequency(med.frequency)
    const dose = typeof med.dosage === 'string' ? med.dosage.trim().slice(0, 100) : ''

    const row = {
      ...base,
      raw_name: name,
      brand_id: resolved ? resolution.brand.id : null,
      resolution_source: resolved ? resolution.source : 'unresolved',
      resolution_confidence: resolved ? resolution.confidence : 0,
      dose_text: dose || null,
      frequency_code: freq.parsed ? freq.code : null,
      frequency_per_day: freq.parsed ? freq.perDay : null,
      food_relation: FOOD.has(med.food_relation) ? med.food_relation : null,
      duration_days: Number.isInteger(med.duration_days) && med.duration_days >= 1 && med.duration_days <= 3650
        ? med.duration_days : null,
      status: 'pending',
      entry_source: 'ocr',
    }
    if (docDate) row.start_date = docDate
    rows.push(row)
  }

  return rows
}
