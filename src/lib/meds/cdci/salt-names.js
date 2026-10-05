/**
 * Maps a CDCI base ingredient name onto the canonical salt name used by the
 * interaction rules, so "Acetaminophen" and "Pantoprazole sodium" meet rules
 * written against "paracetamol" and "pantoprazole".
 */

// Counter-ion and hydration words that are not part of the parent moiety.
// 'sulfate', 'chloride', 'citrate' etc. are deliberately absent: stripping them
// would turn "ferrous sulfate" into "ferrous".
const STRIP = new Set([
  'hydrochloride', 'dihydrochloride', 'hydrobromide', 'sodium', 'potassium',
  'besylate', 'besilate', 'maleate', 'fumarate', 'tartrate', 'succinate',
  'bisulfate', 'bisulphate', 'mesylate',
  'anhydrous', 'dihydrate', 'monohydrate', 'trihydrate', 'hydrate',
])

// CDCI uses INN/USAN names; the seed data and rules use the common Indian name.
const ALIASES = new Map([
  ['acetaminophen', 'paracetamol'],
  ['clavulanate', 'clavulanic acid'],
  ['cholecalciferol', 'vitamin d3'],
  ['ferrous sulfate', 'ferrous sulphate'],
])

export function canonicalSaltName(rawBase) {
  const words = String(rawBase ?? '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
  while (words.length > 1 && STRIP.has(words[words.length - 1])) words.pop()
  const name = words.join(' ')
  return ALIASES.get(name) ?? name
}
