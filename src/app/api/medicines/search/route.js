import { NextResponse } from 'next/server'
import { authenticate } from '@/lib/api-auth'
import { cleanQuery, toSuggestion } from '@/lib/meds/suggestions'

export const runtime = 'nodejs'

export async function GET(request) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const q = cleanQuery(new URL(request.url).searchParams.get('q'))
  if (q.length < 2) return NextResponse.json({ results: [] })

  const { data, error } = await auth.client.rpc('search_medicines', { q, lim: 8 })
  if (error) {
    console.error('[medicines/search]', error.message)
    return NextResponse.json({ error: 'Search failed' }, { status: 500 })
  }
  return NextResponse.json({ results: (data ?? []).map(toSuggestion) })
}
