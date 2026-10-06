import { NextResponse } from 'next/server'
import { authenticate, ownsPatient } from '@/lib/api-auth'
import { groq } from '@/lib/groq'
import { VISION_MODEL } from '@/lib/groq-models'
import { extractionError } from '@/lib/groq-errors'
import { STRIP_PROMPT, parsePrinted } from '@/lib/meds/strip-read'
import { lookupName, printedSaltName, verifyStrip } from '@/lib/meds/strip-verify'
import { resolveBrand } from '@/lib/meds/salt-resolver'
import { makeDbDeps } from '@/lib/meds/db-deps'

export const runtime = 'nodejs'
export const maxDuration = 60

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MAX_BYTES = 4_000_000

const NOT_FOUND = { status: 'unresolved', brand: null, candidate: null, salts: [] }

/** Reads a strip photo and checks it against the catalogue. Saves nothing. */
export async function POST(request, { params }) {
  const auth = await authenticate(request)
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!(await ownsPatient(auth.client, params.id))) {
    return NextResponse.json({ error: 'Patient not found' }, { status: 404 })
  }

  let file
  try {
    file = (await request.formData()).get('file')
  } catch {
    return NextResponse.json({ error: 'Invalid multipart form data' }, { status: 400 })
  }
  if (!file || typeof file === 'string') return NextResponse.json({ error: 'Missing file' }, { status: 400 })
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Please use a JPEG, PNG or WebP photo.' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'That photo is too large. Try again with a smaller one.' }, { status: 400 })
  }

  const base64 = Buffer.from(await file.arrayBuffer()).toString('base64')

  let printed
  try {
    const completion = await groq.chat.completions.create({
      model: VISION_MODEL,
      temperature: 0,
      response_format: { type: 'json_object' },
      reasoning_effort: 'none',
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text: STRIP_PROMPT },
          { type: 'image_url', image_url: { url: `data:${file.type};base64,${base64}` } },
        ],
      }],
    })
    printed = parsePrinted(JSON.parse(completion.choices[0].message.content.trim()))
  } catch (err) {
    const { body, status } = extractionError(err, '[scan]')
    return NextResponse.json(body, { status })
  }

  try {
    const dbMatch = printed.brandName
      ? await resolveBrand(lookupName(printed), makeDbDeps(auth.client))
      : NOT_FOUND

    // Salts we hold, keyed by the canonical name the printed text maps to.
    const names = [...new Set(printed.composition.map(c => printedSaltName(c.salt)).filter(Boolean))]
    const knownSalts = new Map()
    if (names.length > 0) {
      const { data, error } = await auth.client.from('salts').select('id,name,max_daily_mg').in('name', names)
      if (error) throw new Error(error.message)
      for (const s of data ?? []) {
        knownSalts.set(s.name, { saltId: s.id, name: s.name, maxDailyMg: s.max_daily_mg == null ? null : Number(s.max_daily_mg) })
      }
    }

    return NextResponse.json({ printed, verification: verifyStrip(printed, dbMatch, knownSalts) })
  } catch (err) {
    console.error('[scan] verification failed:', err.message)
    return NextResponse.json({ error: 'Could not check this medicine against the database. Please try again.' }, { status: 500 })
  }
}
