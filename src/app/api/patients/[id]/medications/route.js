import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { loadMedData, loadBatchLookups } from '@/lib/meds/review-data'
import { prepareBatch } from '@/lib/meds/medication-input'
import { dropDuplicateOpenRows, finishedRowsToComplete, saltsForRow } from '@/lib/meds/review'
import { isActive } from '@/lib/meds/engine-input'
import { todayInIndia } from '@/lib/dates'

export const runtime = 'nodejs'

async function guard(request, params) {
  const auth = await authenticate(request)
  if (!auth) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  if (!(await ownsPatient(auth.client, params.id))) {
    return { response: NextResponse.json({ error: 'Patient not found' }, { status: 404 }) }
  }
  return { auth }
}

export async function GET(request, { params }) {
  const { auth, response } = await guard(request, params)
  if (response) return response

  try {
    const data = await loadMedData(auth.client, params.id, { statuses: ['pending', 'active', 'completed', 'stopped'] })
    const today = todayInIndia()
    const medications = data.rows.map(r => ({ ...r, salts: saltsForRow(r, data), active: isActive(r, today) }))
    return NextResponse.json({ medications })
  } catch (err) {
    console.error('[medications GET]', err.message)
    return NextResponse.json({ error: 'Could not load medicines' }, { status: 500 })
  }
}

export async function POST(request, { params }) {
  const { auth, response } = await guard(request, params)
  if (response) return response

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const today = todayInIndia()
    const lookups = await loadBatchLookups(auth.client, body?.medications)
    const prepared = prepareBatch(body, lookups, today)
    if (!prepared.ok) return NextResponse.json({ error: prepared.error, index: prepared.index }, { status: 400 })

    const open = await auth.client
      .from('patient_medications').select('id,brand_id,raw_name,status,end_date')
      .eq('patient_id', params.id).in('status', ['pending', 'active'])
    if (open.error) throw new Error(open.error.message)

    const { duplicates } = dropDuplicateOpenRows(prepared.rows, open.data ?? [], today)
    if (duplicates.length > 0) {
      const names = duplicates.map(d => d.raw_name)
      return NextResponse.json({ error: `Already in this patient's list: ${names.join(', ')}`, duplicates: names }, { status: 409 })
    }

    // A finished course still holds the database's one-open-row slot for its product; close it first.
    const finishedIds = finishedRowsToComplete(prepared.rows, open.data ?? [], today)
    if (finishedIds.length > 0) {
      const closed = await auth.client
        .from('patient_medications').update({ status: 'completed' })
        .eq('patient_id', params.id).in('id', finishedIds)
      if (closed.error) throw new Error(closed.error.message)
    }

    const { data, error } = await auth.client
      .from('patient_medications')
      .insert(prepared.rows.map(r => ({ ...r, user_id: auth.user.id, patient_id: params.id })))
      .select()
    if (error) {
      if (error.code === '23505') {
        return NextResponse.json({ error: 'One of these medicines was just added. Refresh and try again.' }, { status: 409 })
      }
      throw new Error(error.message)
    }
    return NextResponse.json({ medications: data }, { status: 201 })
  } catch (err) {
    console.error('[medications POST]', err.message)
    return NextResponse.json({ error: 'Could not save medicines' }, { status: 500 })
  }
}
