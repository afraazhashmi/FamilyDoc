import { supabase } from '@/lib/supabase'

/** Browser fetch that adds the signed-in user's JWT and turns failures into Errors carrying the server's message. */
export async function authedFetch(path, init = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Please sign in again.')

  const res = await fetch(path, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${session.access_token}` },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(body.error ?? 'Something went wrong. Please try again.')
    err.status = res.status
    err.body = body
    throw err
  }
  return body
}

const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export const searchMedicines = q => authedFetch(`/api/medicines/search?q=${encodeURIComponent(q)}`)

export function scanStrip(patientId, file) {
  const form = new FormData()
  form.append('file', file)
  return authedFetch(`/api/patients/${patientId}/medications/scan`, { method: 'POST', body: form })
}

export const fetchMedications = patientId => authedFetch(`/api/patients/${patientId}/medications`)
export const fetchReview = patientId => authedFetch(`/api/patients/${patientId}/review`)
export const previewReview = (patientId, body) => authedFetch(`/api/patients/${patientId}/review/preview`, json('POST', body))
export const saveMedications = (patientId, body) => authedFetch(`/api/patients/${patientId}/medications`, json('POST', body))
export const patchMedication = (id, body) => authedFetch(`/api/medications/${id}`, json('PATCH', body))
