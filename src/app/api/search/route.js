import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { generateEmbedding } from '@/lib/embeddings'

// Needs the Node.js runtime for the ONNX embedding model.
export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(request) {
  // ── 1. Parse JSON body ───────────────────────────────────────────────────
  let body
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const { query, patient_id } = body

  // ── 2. Validate input ────────────────────────────────────────────────────
  if (!query || typeof query !== 'string' || !query.trim()) {
    return NextResponse.json({ error: 'Missing or empty query' }, { status: 400 })
  }
  if (!patient_id) {
    return NextResponse.json({ error: 'Missing patient_id' }, { status: 400 })
  }

  // ── 3. Authenticate ──────────────────────────────────────────────────────
  const authHeader = request.headers.get('authorization') ?? ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null

  if (!token) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabaseAuth = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )
  const { data: { user }, error: authError } = await supabaseAuth.auth.getUser(token)

  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // ── 4. Generate query embedding ──────────────────────────────────────────
  let queryEmbedding
  try {
    queryEmbedding = await generateEmbedding(query.trim())
  } catch (err) {
    return NextResponse.json(
      { error: `Embedding generation failed: ${err.message}` },
      { status: 500 }
    )
  }

  // ── 5. Run vector similarity search via Supabase RPC ────────────────────
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  const { data, error: rpcError } = await supabaseAdmin.rpc('match_documents', {
    query_embedding: queryEmbedding,
    match_count: 8,
    filter_patient_id: patient_id,
  })

  if (rpcError) {
    return NextResponse.json(
      { error: `Search failed: ${rpcError.message}` },
      { status: 500 }
    )
  }

  // ── 6. Return results ────────────────────────────────────────────────────
  return NextResponse.json({ results: data ?? [] })
}
