/**
 * Minimal CSV writer for PostgreSQL's `\copy ... csv header`.
 * null/undefined become an empty unquoted field, which COPY reads as NULL.
 */
function csvField(value) {
  if (value === null || value === undefined) return ''
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** @param {object[]} rows  @param {string[]} columns  Property names, in output order. */
export function toCsv(rows, columns) {
  const lines = [columns.join(',')]
  for (const row of rows) lines.push(columns.map(c => csvField(row[c])).join(','))
  return lines.join('\n') + '\n'
}
