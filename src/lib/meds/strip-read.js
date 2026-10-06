/**
 * The vision prompt for medicine strips and the parser for its answer. Pure.
 * The model is only a transcriber: anything it cannot read must come back null,
 * because a composition completed from "what this brand usually contains" would
 * defeat the purpose of verifying against the database.
 */

export const STRIP_PROMPT = `You are reading a photograph of a medicine strip, blister pack, bottle or carton label.
Return ONLY valid JSON with this exact shape:

{
  "brand_name": string | null,
  "strength_text": string | null,
  "manufacturer": string | null,
  "expiry": string | null,
  "composition": [{ "salt": string, "strength": number | null, "unit": string | null }]
}

Rules:
- Transcribe only what is printed and clearly legible. Use null for anything you cannot read.
- "composition" lists the active ingredients printed on the label (for example "Each uncoated tablet contains: Paracetamol IP 650 mg"), one entry per ingredient. If no composition is printed, return [].
- Never complete, correct or guess an ingredient or a strength from your own knowledge of the brand. Do not guess.
- "strength" is the number only; "unit" is exactly as printed (mg, g, mcg, ml, IU, %).
- If the image is not a medicine label, return null for every field and [] for composition.`

const MAX_COMPOSITION = 12

const text = v => (typeof v === 'string' && v.trim() ? v.trim() : null)

function number(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim())) return Number(v.trim())
  return null
}

export function parsePrinted(json) {
  const src = json && typeof json === 'object' ? json : {}
  const composition = (Array.isArray(src.composition) ? src.composition : [])
    .filter(c => c && typeof c === 'object' && text(c.salt))
    .slice(0, MAX_COMPOSITION)
    .map(c => ({ salt: text(c.salt), strength: number(c.strength), unit: text(c.unit)?.toLowerCase() ?? null }))

  return {
    brandName: text(src.brand_name),
    strengthText: text(src.strength_text),
    manufacturer: text(src.manufacturer),
    expiry: text(src.expiry),
    composition,
  }
}
