import { NextResponse } from 'next/server'
import { authenticate } from '@/lib/api-auth'
import { buildPatch, isUuid } from '@/lib/meds/medication-input'

export const runtime = 'nodejs'

export async function PATCH(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!isUuid(params.id)) return NextResponse.json({ error: 'Medicine not found' }, { status: 404 })

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const built = buildPatch(body)
  if (!built.ok) return NextResponse.json({ error: built.error }, { status: 400 })

  const { data, error } = await auth.client
    .from('patient_medications').update(built.patch).eq('id', params.id).select().maybeSingle()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'This medicine is already on the active list.' }, { status: 409 })
    }
    console.error('[medications PATCH]', error.message)
    return NextResponse.json({ error: 'Could not update the medicine' }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: 'Medicine not found' }, { status: 404 })
  return NextResponse.json({ medication: data })
}
