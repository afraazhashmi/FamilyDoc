import { createClient } from '@supabase/supabase-js'
import { isUuid } from '@/lib/meds/medication-input'

/**
 * Verifies the Bearer JWT and returns the user plus a Supabase client that
 * carries that JWT, so every query it makes is filtered by row level security.
 * Returns null when the request is not authenticated.
 */
export async function authenticate(request) {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return null

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  const { data: { user } = {}, error } = await createClient(url, anon).auth.getUser(token)
  if (error || !user) return null

  const client = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } })
  return { user, client, token }
}

/** True when row level security lets the caller see this patient. */
export async function ownsPatient(client, patientId) {
  if (!isUuid(patientId)) return false
  const { data } = await client.from('patients').select('id').eq('id', patientId).maybeSingle()
  return Boolean(data)
}
