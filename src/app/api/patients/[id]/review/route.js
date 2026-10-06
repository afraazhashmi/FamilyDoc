import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { loadMedData } from '@/lib/meds/review-data'
import { assembleReview } from '@/lib/meds/review'
import { todayInIndia } from '@/lib/dates'

export const runtime = 'nodejs'

export async function GET(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!(await ownsPatient(auth.client, params.id))) {
    return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
  }

  try {
    const data = await loadMedData(auth.client, params.id)
    return NextResponse.json(assembleReview(data, todayInIndia()))
  } catch (err) {
    console.error('[review GET]', err.message)
    return NextResponse.json({ error: 'Could not run the review' }, { status: 500 })
  }
}
