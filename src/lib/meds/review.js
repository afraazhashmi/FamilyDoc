import { openRowKey } from './medication-input'

/**
 * Review orchestration. Pure: rows and salts are loaded by the caller.
 */

const OPEN = new Set(['pending', 'active'])

/** Splits new rows into those that are new and those whose product is already open. */
export function dropDuplicateOpenRows(newRows, existingRows) {
  const seen = new Set(existingRows.filter(r => OPEN.has(r.status)).map(openRowKey))
  const keep = []
  const duplicates = []
  for (const row of newRows) {
    const key = openRowKey(row)
    if (seen.has(key)) duplicates.push(row)
    else { seen.add(key); keep.push(row) }
  }
  return { keep, duplicates }
}
