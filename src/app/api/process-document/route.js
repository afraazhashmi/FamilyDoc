import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { PDFParse } from 'pdf-parse'
import { groq } from '@/lib/groq'
import { generateEmbedding } from '@/lib/embeddings'
import { TEXT_MODEL, VISION_MODEL } from '@/lib/groq-models'
import { extractionError as groqExtractionError } from '@/lib/groq-errors'
import { makeDbDeps } from '@/lib/meds/db-deps'
import { buildPendingRows } from '@/lib/meds/ingest'
import { dropDuplicateOpenRows } from '@/lib/meds/review'

// ── Constants ────────────────────────────────────────────────────────────────

const MAX_TEXT_LENGTH = 12000

const SYSTEM_PROMPT = `You are a medical document parser. Extract structured data and return ONLY valid JSON.
Rules:
- No markdown, no code fences, no explanation — JSON object only
- Missing fields must be null (never undefined or empty string)
- Arrays must always be arrays (use [] when empty, never null)`

// Prompt for text-based extraction (PDFs)
function buildTextPrompt(text) {
  return `Extract medical data from the document text below and return JSON with this exact shape:

{
  "doc_type": "prescription" | "report",
  "title": string | null,
  "doctor": string | null,
  "date": string | null,
  "summary": string,
  "extracted_data": object
}

"summary" is required: one or two plain sentences describing what this
document says. Never return an empty string for it.

When doc_type is "prescription", extracted_data must be:
{
  "patient_name": string | null,
  "doctor_name": string | null,
  "age": string | null,
  "hospital": string | null,
  "issue": string | null,
  "diagnosis": string | null,
  "medications": [{ "name": string, "dosage": string, "frequency": string | null, "duration_days": number | null, "food_relation": "before" | "after" | "with" | null }],
  "tests": [string]
}

When doc_type is "report", extracted_data must be:
{
  "lab_name": string | null,
  "patient_name": string | null,
  "technician_name": string | null,
  "tests": [{ "name": string, "baseline_value": string, "calculated_value": string, "diagnosis": string }]
}

Document text:
${text}`
}

// Prompt for vision-based extraction (images / handwritten docs)
// Asks for raw_text transcription so we have something to embed.
const VISION_PROMPT = `Carefully read and transcribe this medical document image — it may be handwritten.
Return JSON with this exact shape:

{
  "raw_text": "complete verbatim transcription of every word visible in the image",
  "doc_type": "prescription" | "report",
  "title": string | null,
  "doctor": string | null,
  "date": string | null,
  "summary": string,
  "extracted_data": object
}

"summary" is required: one or two plain sentences describing what this
document says. Never return an empty string for it.

When doc_type is "prescription", extracted_data must be:
{
  "patient_name": string | null,
  "doctor_name": string | null,
  "age": string | null,
  "hospital": string | null,
  "issue": string | null,
  "diagnosis": string | null,
  "medications": [{ "name": string, "dosage": string, "frequency": string | null, "duration_days": number | null, "food_relation": "before" | "after" | "with" | null }],
  "tests": [string]
}

When doc_type is "report", extracted_data must be:
{
  "lab_name": string | null,
  "patient_name": string | null,
  "technician_name": string | null,
  "tests": [{ "name": string, "baseline_value": string, "calculated_value": string, "diagnosis": string }]
}`

// ── Helpers ──────────────────────────────────────────────────────────────────

const extractionError = err => groqExtractionError(err, '[process-document]')

function normaliseArrays(extractedData) {
  if (!extractedData) return extractedData
  const d = { ...extractedData }
  if ('medications' in d) d.medications = d.medications ?? []
  if ('tests' in d) d.tests = d.tests ?? []
  return d
}

function toISODate(raw) {
  if (!raw) return null
  const d = new Date(raw)
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  // DD/MM/YYYY or DD-MM-YYYY
  const m = raw.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/)
  if (m) {
    const iso = new Date(`${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`)
    if (!isNaN(iso.getTime())) return iso.toISOString().slice(0, 10)
  }
  return null
}

// ── Runtime config ───────────────────────────────────────────────────────────

// Needs the Node.js runtime: pdf-parse and the ONNX embedding model both use
// native Node APIs. The vision-model call plus a cold-start model download is
// the slowest path, so allow well above the 10s default.
export const runtime = 'nodejs'
export const maxDuration = 60

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(request) {
  // ── 1. Parse form data ───────────────────────────────────────────────────
  let formData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json({ error: 'Invalid multipart form data' }, { status: 400 })
  }

  const file = formData.get('file')
  const patientId = formData.get('patient_id')

  if (!file || !patientId) {
    return NextResponse.json(
      { error: 'Missing required fields: file and patient_id' },
      { status: 400 }
    )
  }

  // ── 2. Authenticate user ─────────────────────────────────────────────────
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

  const userId = user.id

  // ── 3. Buffer the file ───────────────────────────────────────────────────
  const bytes = await file.arrayBuffer()
  const buffer = Buffer.from(bytes)
  const fileType = file.type

  // ── 4–7. OCR + Extraction (path splits by file type) ────────────────────
  //
  //  PDF   → pdf-parse (text) → Groq llama-3.3-70b (text model)
  //  Image → Groq llama-3.2-90b-vision (reads image directly)
  //
  // The vision path is far more accurate for handwritten prescriptions
  // because it understands cursive/mixed-script text without a separate OCR step.

  let rawText = ''
  let extractedDoc

  if (fileType === 'application/pdf') {
    // ── PDF path ───────────────────────────────────────────────────────────
    const parser = new PDFParse({ data: buffer })
    try {
      const result = await parser.getText()
      rawText = result.text
    } catch (err) {
      return NextResponse.json(
        { error: `PDF read failed: ${err.message}` },
        { status: 422 }
      )
    } finally {
      await parser.destroy()
    }

    if (!rawText?.trim()) {
      return NextResponse.json(
        { error: 'No text could be extracted from this PDF' },
        { status: 422 }
      )
    }

    const processedText =
      rawText.length > MAX_TEXT_LENGTH
        ? rawText.slice(0, MAX_TEXT_LENGTH) + '\n...[truncated]'
        : rawText

    try {
      const completion = await groq.chat.completions.create({
        model: TEXT_MODEL,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildTextPrompt(processedText) },
        ],
      })
      extractedDoc = JSON.parse(completion.choices[0].message.content.trim())
    } catch (err) {
      const { body, status } = extractionError(err)
      return NextResponse.json(body, { status })
    }
  } else {
    // ── Image path (JPEG / PNG) ────────────────────────────────────────────
    // Skip Tesseract entirely. Send the image straight to a vision model.
    // This handles: handwritten prescriptions, scans, camera captures,
    // mixed Hindi/English text, and messy doctor handwriting.
    const base64 = buffer.toString('base64')

    try {
      const completion = await groq.chat.completions.create({
        model: VISION_MODEL,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        // Without this the model burns its output allowance on reasoning
        // tokens and returns no JSON at all.
        reasoning_effort: 'none',
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: [
              { type: 'text', text: VISION_PROMPT },
              {
                type: 'image_url',
                image_url: { url: `data:${fileType};base64,${base64}` },
              },
            ],
          },
        ],
      })

      const result = JSON.parse(completion.choices[0].message.content.trim())
      // Hoist raw_text out; rest becomes extractedDoc
      rawText = result.raw_text || ''
      const { raw_text, ...rest } = result
      extractedDoc = rest
    } catch (err) {
      const { body, status } = extractionError(err)
      return NextResponse.json(body, { status })
    }

    if (!extractedDoc?.doc_type) {
      return NextResponse.json(
        { error: 'Could not identify a medical document in this image' },
        { status: 422 }
      )
    }
  }

  extractedDoc.extracted_data = normaliseArrays(extractedDoc.extracted_data)
  const safeDate = toISODate(extractedDoc.date)

  // ── 8. Generate embedding ────────────────────────────────────────────────
  let embedding
  try {
    const embeddingInput = extractedDoc.summary || rawText
    embedding = await generateEmbedding(embeddingInput)
  } catch (err) {
    return NextResponse.json(
      { error: `Embedding generation failed: ${err.message}` },
      { status: 500 }
    )
  }

  // ── 9. Insert into documents table ──────────────────────────────────────
  const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
  )

  let documentId
  try {
    const { data, error: insertError } = await supabaseAdmin
      .from('documents')
      .insert({
        user_id: userId,
        patient_id: patientId,
        file_type: fileType,
        doc_type: extractedDoc.doc_type,
        title: extractedDoc.title,
        doctor: extractedDoc.doctor,
        date: safeDate,
        summary: extractedDoc.summary,
        raw_text: rawText,
        embedding,
        extracted_data: extractedDoc.extracted_data,
      })
      .select('id')
      .single()

    if (insertError) throw insertError
    documentId = data.id
  } catch (err) {
    return NextResponse.json(
      { error: `Database insert failed: ${err.message}` },
      { status: 500 }
    )
  }

  // ── 10. Upload file to Supabase Storage ──────────────────────────────────
  const storagePath = `${userId}/${patientId}/${documentId}`

  try {
    const { error: storageError } = await supabaseAdmin.storage
      .from('medical-docs')
      .upload(storagePath, buffer, { contentType: fileType, upsert: false })

    if (storageError) throw storageError

    await supabaseAdmin
      .from('documents')
      .update({ file_url: storagePath })
      .eq('id', documentId)
  } catch (err) {
    console.error('[process-document] Storage upload failed:', err.message)
  }

  // ── 10b. Suggest medicines for review ────────────────────────────────────
  // Never fails the upload: the document is already saved at this point.
  let suggestedMedications = 0
  if (extractedDoc.doc_type === 'prescription') {
    try {
      const candidates = await buildPendingRows(extractedDoc.extracted_data?.medications, {
        deps: makeDbDeps(supabaseAdmin),
        base: { user_id: userId, patient_id: patientId, document_id: documentId },
        docDate: safeDate,
      })
      const { data: open } = await supabaseAdmin
        .from('patient_medications').select('brand_id,raw_name,status')
        .eq('patient_id', patientId).in('status', ['pending', 'active'])
      const { keep } = dropDuplicateOpenRows(candidates, open ?? [])
      if (keep.length > 0) {
        const { error: suggestError } = await supabaseAdmin.from('patient_medications').insert(keep)
        if (suggestError) throw suggestError
        suggestedMedications = keep.length
      }
    } catch (err) {
      console.error('[process-document] medication suggestions failed:', err.message)
    }
  }

  // ── 11. Return success ───────────────────────────────────────────────────
  return NextResponse.json({
    success: true,
    document_id: documentId,
    doc_type: extractedDoc.doc_type,
    summary: extractedDoc.summary,
    suggested_medications: suggestedMedications,
  })
}
