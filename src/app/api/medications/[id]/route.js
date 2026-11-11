import { NextResponse } from 'next/server'
import { authenticate } from '@/lib/api-auth'
import { buildPatch, isUuid } from '@/lib/meds/medication-input'
import { closeFinishedCourses } from '@/lib/meds/finished-courses'
import { todayInIndia } from '@/lib/dates'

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

  // Confirming a pending suggestion makes it open, and the database allows one open row per patient
  // and product, so a finished course of the same product (still 'active', end date passed) must be
  // closed first or the update fails with a misleading "already on the active list".
  if (built.requireStatus) {
    try {
      const cur = await auth.client
        .from('patient_medications').select('patient_id,brand_id,raw_name,status')
        .eq('id', params.id).maybeSingle()
      if (cur.data?.status === built.requireStatus) {
        const open = await auth.client
          .from('patient_medications').select('id,brand_id,raw_name,status,end_date')
          .eq('patient_id', cur.data.patient_id).in('status', ['pending', 'active'])
        if (open.error) throw new Error(open.error.message)
        await closeFinishedCourses(auth.client, cur.data.patient_id, [cur.data], open.data ?? [], todayInIndia())
      }
    } catch (err) {
      console.error('[medications PATCH] closing finished courses:', err.message)
      return NextResponse.json({ error: 'Could not update the medicine' }, { status: 500 })
    }
  }

  let query = auth.client.from('patient_medications').update(built.patch).eq('id', params.id)
  // Confirming only promotes a pending suggestion; it must never revive a stopped medicine.
  if (built.requireStatus) query = query.eq('status', built.requireStatus)
  const { data, error } = await query.select().maybeSingle()

  if (error) {
    if (error.code === '23505') {
      return NextResponse.json({ error: 'This medicine is already on the active list.' }, { status: 409 })
    }
    console.error('[medications PATCH]', error.message)
    return NextResponse.json({ error: 'Could not update the medicine' }, { status: 500 })
  }
  if (!data) {
    const message = built.requireStatus ? 'That suggestion is no longer waiting for confirmation.' : 'Medicine not found'
    return NextResponse.json({ error: message }, { status: 404 })
  }
  return NextResponse.json({ medication: data })
}
