/**
 * Parses a CDCI generic name into ingredients with strengths.
 *
 * CDCI names follow one grammar: "<Base> [(as <salt>)] <amount> <unit>", joined
 * by " and ", followed by the dose form, e.g.
 *   "Acetaminophen 325 mg and ibuprofen 400 mg oral tablet"
 *   "Pantoprazole (as pantoprazole sodium) 20 mg gastro-resistant oral tablet"
 * The base name is the parent moiety, and the strength is expressed as that base.
 */

// Dose-form phrases that contain " and " and would otherwise split an ingredient.
const PRE_CLEAN = [
  /conventional release and prolonged-release/gi,
  /gastro-resistant and prolonged-release/gi,
  /\bear and eye\b/gi,
]

const UNIT =
  '(?:million\\s+)?' +
  '(?:microgram|milligram|nanogram|mg|g|mcg|ng|unit|iu|miu|mmol|meq|microliter|mbq|mci|ml|%)' +
  '(?:\\s*/\\s*(?:\\d[\\d.,]*\\s*)?(?:ml|mg|g|actuation|vial|dose|l|unit|cm2|hour|h|patch|sachet|tablet|capsule|kg))?'

/** Regex source for "<unit>[/<per>]"; shared with brand-name parsing. */
export const UNIT_PATTERN = UNIT

const PART = new RegExp(
  `^(.+?)(?:\\s+\\(as\\s+[^)]*\\))?\\s+(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNIT})(?=\\s|$)`,
  'i'
)

/**
 * @returns {Array<{name: string, amount: number, unit: string}> | null}
 *   null when the name does not follow the grammar, so callers can skip and
 *   report the row instead of loading a half-understood composition.
 */
export function parseGenericName(name) {
  if (typeof name !== 'string' || !name.trim()) return null

  let text = name
  for (const re of PRE_CLEAN) text = text.replace(re, ' ')

  const ingredients = []
  for (const part of text.split(/\s+and\s+/i)) {
    const m = PART.exec(part.trim())
    if (!m) return null
    ingredients.push({
      name: m[1].trim().toLowerCase(),
      amount: Number(m[2].replace(/,/g, '')),
      unit: m[3].toLowerCase().replace(/\s+/g, ''),
    })
  }
  return ingredients
}

const TO_MG = {
  mg: v => v,
  milligram: v => v,
  g: v => v * 1000,
  mcg: v => v / 1000,
  microgram: v => v / 1000,
  ng: v => v / 1e6,
  nanogram: v => v / 1e6,
}

/**
 * Converts a plain per-unit mass strength to milligrams. Concentrations
 * ("mg/5ml"), international units, percentages etc. return null: they cannot be
 * turned into a per-dose mg figure without knowing the volume or dose, and a
 * wrong number is worse than an unknown one.
 */
export function strengthToMg(amount, unit) {
  const convert = TO_MG[unit]
  if (!convert || !Number.isFinite(amount)) return null
  return Number(convert(amount).toFixed(9))
}
