import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { loadMedData, loadBatchLookups } from '@/lib/meds/review-data'
import { prepareBatch } from '@/lib/meds/medication-input'
import { assembleReview, mergeTray, computeEndDate } from '@/lib/meds/review'
import { todayInIndia } from '@/lib/dates'

export const runtime = 'nodejs'

/** Findings for unsaved tray rows plus the patient's existing medicines. Writes nothing. */
export async function POST(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!(await ownsPatient(auth.client, params.id))) {
    return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
  }

  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  try {
    const today = todayInIndia()
    const prepared = prepareBatch(body, await loadBatchLookups(auth.client, body?.medications), today)
    if (!prepared.ok) return NextResponse.json({ error: prepared.error, index: prepared.index }, { status: 400 })

    const tray = prepared.rows.map((r, i) => {
      const start = r.start_date ?? today
      return { ...r, id: `tray-${i}`, start_date: start, end_date: computeEndDate(start, r.duration_days) }
    })

    const data = await loadMedData(auth.client, params.id, { extraRows: tray })
    const { rows, duplicates } = mergeTray(data.rows, tray, today)
    return NextResponse.json({
      ...assembleReview({ ...data, rows }, today),
      duplicates: duplicates.map(d => d.raw_name),
    })
  } catch (err) {
    console.error('[review preview]', err.message)
    return NextResponse.json({ error: 'Could not run the preview' }, { status: 500 })
  }
}
