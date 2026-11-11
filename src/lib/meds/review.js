import { openRowKey } from './medication-input'
import { isActive, toEngineMed, toEngineRule } from './engine-input'
import { checkInteractions } from './interactions'
import { buildSchedule, DEFAULT_PREFS } from './scheduler'

/**
 * Review orchestration. Pure: rows, salts and rules are loaded by the caller.
 */

const OPEN = new Set(['pending', 'active'])

/**
 * A row still holds its product's "open" slot. Nothing ever moves a finished course to 'completed',
 * so a 5-day course keeps status 'active' after its end date; with `today` given, such a row no
 * longer counts as open, so the same medicine can be added again. Without `today` it is status only.
 */
function isOpenRow(row, today) {
  if (!OPEN.has(row.status)) return false
  return !(today && row.status === 'active' && row.end_date && row.end_date < today)
}

/** Splits new rows into those that are new and those whose product is already open. */
export function dropDuplicateOpenRows(newRows, existingRows, today) {
  const seen = new Set(existingRows.filter(r => isOpenRow(r, today)).map(openRowKey))
  const keep = []
  const duplicates = []
  for (const row of newRows) {
    const key = openRowKey(row)
    if (seen.has(key)) duplicates.push(row)
    else { seen.add(key); keep.push(row) }
  }
  return { keep, duplicates }
}

/** Mirrors the generated column `end_date = start_date + duration_days`. */
export function computeEndDate(startDate, durationDays) {
  if (!startDate || !Number.isInteger(durationDays)) return null
  const d = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return null
  d.setUTCDate(d.getUTCDate() + durationDays)
  return d.toISOString().slice(0, 10)
}

const num = v => (v == null ? null : Number(v))

export function indexSalts(brandSaltRows, saltRows) {
  const saltsByBrand = new Map()
  for (const bs of brandSaltRows ?? []) {
    if (!bs.salts) continue
    const list = saltsByBrand.get(bs.brand_id) ?? []
    list.push({
      saltId: bs.salts.id,
      name: bs.salts.name,
      strengthMg: num(bs.strength_mg),
      maxDailyMg: num(bs.salts.max_daily_mg),
    })
    saltsByBrand.set(bs.brand_id, list)
  }
  const saltsById = new Map((saltRows ?? []).map(s => [s.id, s]))
  return { saltsByBrand, saltsById }
}

export function saltsForRow(row, { saltsByBrand, saltsById }) {
  if (row.brand_id) return saltsByBrand.get(row.brand_id) ?? []
  return (row.custom_composition ?? [])
    .map(c => {
      const s = saltsById.get(c.salt_id)
      return s
        ? { saltId: s.id, name: s.name, strengthMg: num(c.strength_mg), maxDailyMg: num(s.max_daily_mg) }
        : null
    })
    .filter(Boolean)
}

/** Existing rows plus the tray rows that are not already open for the patient. */
export function mergeTray(existingRows, trayRows, today) {
  const { keep, duplicates } = dropDuplicateOpenRows(trayRows, existingRows, today)
  return { rows: [...existingRows, ...keep], duplicates }
}

/**
 * Ids of finished courses (still 'active', end date passed) of the same products as the new rows.
 * They must be marked 'completed' before the new rows are saved, because the database allows only
 * one pending or active row per patient and product.
 */
export function finishedRowsToComplete(newRows, existingRows, today) {
  const wanted = new Set(newRows.map(openRowKey))
  return existingRows
    .filter(r => OPEN.has(r.status) && !isOpenRow(r, today) && wanted.has(openRowKey(r)))
    .map(r => r.id)
}

export function assembleReview({ rows, saltsByBrand, saltsById, rules }, today, prefs = DEFAULT_PREFS) {
  const index = { saltsByBrand, saltsById }
  const active = rows
    .filter(r => isActive(r, today))
    .map(r => toEngineMed(r, saltsForRow(r, index)))
  const engineRules = (rules ?? []).map(toEngineRule)

  const notCounted = [
    ...rows.filter(r => r.status === 'pending').map(r => ({ id: r.id, name: r.raw_name, reason: 'pending' })),
    ...active.filter(m => m.resolutionSource === 'unresolved').map(m => ({ id: m.id, name: m.rawName, reason: 'unresolved' })),
    // Counted, but some printed ingredients are not in our database, so the check is only partial.
    ...rows
      .filter(r => isActive(r, today) && r.verification?.excludedSalts?.length > 0)
      .map(r => ({ id: r.id, name: r.raw_name, reason: 'partial', detail: r.verification.excludedSalts.join(', ') })),
  ]

  return {
    findings: checkInteractions(active, engineRules),
    schedule: buildSchedule(active, engineRules, prefs),
    notCounted,
    checked: active.length,
  }
}
