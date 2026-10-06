import { normalizeBrandName } from './normalize'

/** The search string sent to the database: same normaliser as the resolver, no wildcard characters. */
export function cleanQuery(raw) {
  if (typeof raw !== 'string') return ''
  return normalizeBrandName(raw).normalized.slice(0, 60)
}

export function toSuggestion(row) {
  return { key: `${row.kind}:${row.id}`, kind: row.kind, id: row.id, label: row.label, detail: row.detail ?? null }
}
