/**
 * Normalises a raw medicine string into a stable match key plus extracted metadata.
 *
 * The `normalized` field is what gets matched against `brands.normalized_name`,
 * so seed data and this function must agree exactly.
 */

const FORM_WORDS = new Set([
  'tab', 'tabs', 'tablet', 'tablets',
  'cap', 'caps', 'capsule', 'capsules',
  'syp', 'syr', 'syrup',
  'inj', 'injection',
  'susp', 'suspension',
  'oint', 'ointment',
  'drop', 'drops',
  'cream', 'gel', 'lotion',
])

const UNITS = ['mcg', 'mg', 'ml', 'g']

// '650mg' → ['650', 'mg'];  '650' → ['650', null]
const NUMBER_TOKEN = new RegExp(`^(\\d+(?:\\.\\d+)?)(${UNITS.join('|')})?$`)

/**
 * Inserts a space between a letter and a following digit: 'Dolo650' → 'Dolo 650'.
 *
 * Deliberately one-directional. Splitting digit→letter would break '650mg' into
 * '650 mg', losing the unit and leaking 'mg' into the match key.
 */
function splitLetterDigit(text) {
  return text.replace(/([a-z])(\d)/g, '$1 $2')
}

export function normalizeBrandName(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return { normalized: '', base: '', strength: null, unit: null }
  }

  // Keep digits, letters, spaces and decimal points; everything else becomes a space.
  let text = raw
    .toLowerCase()
    .replace(/[^a-z0-9. ]+/g, ' ')
    // A dot is only meaningful between digits ('0.5'); elsewhere it is punctuation ('Tab.').
    .replace(/\.(?!\d)/g, ' ')
    .replace(/(?<!\d)\./g, ' ')

  text = splitLetterDigit(text)

  const tokens = text.split(/\s+/).filter(Boolean)

  const normalizedTokens = []
  let strength = null
  let unit = null
  const baseTokens = []

  for (const token of tokens) {
    if (FORM_WORDS.has(token)) continue

    const match = token.match(NUMBER_TOKEN)
    if (match) {
      // The first numeric token is the strength; later ones stay as plain tokens.
      if (strength === null) {
        strength = parseFloat(match[1])
        unit = match[2] ?? null
      }
      normalizedTokens.push(match[1])
      continue
    }

    normalizedTokens.push(token)
    baseTokens.push(token)
  }

  return {
    normalized: normalizedTokens.join(' '),
    base: baseTokens.join(' '),
    strength,
    unit,
  }
}
