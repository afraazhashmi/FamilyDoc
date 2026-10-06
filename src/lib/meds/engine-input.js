import { parseFrequency } from './frequency'

/**
 * Maps database rows into the shapes the pure engine modules expect.
 * No I/O: the caller loads salts and rules and passes them in.
 */

/** An active row whose course has not ended. `today` is 'YYYY-MM-DD'. */
export function isActive(row, today) {
  if (row.status !== 'active') return false
  // A course that has not started yet is not being taken, so it is not part of today's checks.
  if (row.start_date && row.start_date > today) return false
  return !row.end_date || row.end_date >= today
}

export function toEngineMed(row, salts) {
  const freq = parseFrequency(row.frequency_code)
  const unresolved = row.resolution_source === 'unresolved'

  return {
    id: row.id,
    rawName: row.raw_name,
    resolutionSource: row.resolution_source,
    resolutionConfidence: Number(row.resolution_confidence ?? 0),
    // An unresolved medicine carries no salts, so it can never enter a check.
    salts: unresolved ? [] : (salts ?? []),
    frequencyPerDay: row.frequency_per_day ?? freq.perDay,
    unitsPerDay: freq.parsed ? freq.unitsPerDay : null,
    asNeeded: freq.asNeeded,
    slots: freq.slots,
    atBedtime: freq.atBedtime,
    foodRelation: row.food_relation ?? null,
    doseText: row.dose_text ?? null,
  }
}

export function toEngineRule(row) {
  return {
    saltAId: row.salt_a_id,
    saltBId: row.salt_b_id,
    severity: row.severity,
    mechanism: row.mechanism,
    clinicalAdvice: row.clinical_advice,
    separationHours: row.separation_hours == null ? null : Number(row.separation_hours),
    sourceRef: row.source_ref,
  }
}
