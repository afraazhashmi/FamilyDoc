/**
 * Parses a CDCI flat-file (tab-separated, header row, no quoting) into row
 * objects keyed by header name. Handles a BOM, CRLF line endings, blank lines
 * and rows with fewer cells than the header.
 */
export function parseTsv(text) {
  const lines = String(text ?? '')
    .replace(/^﻿/, '')
    .split('\n')
    .map(line => line.replace(/\r$/, ''))
    .filter(line => line.length > 0)

  if (lines.length === 0) return []

  const header = lines[0].split('\t')

  return lines.slice(1).map(line => {
    const cells = line.split('\t')
    const row = {}
    header.forEach((name, i) => {
      row[name] = (cells[i] ?? '').trim()
    })
    return row
  })
}
