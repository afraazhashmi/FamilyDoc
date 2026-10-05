/**
 * Maps a CDCI base ingredient name onto the canonical salt name used by the
 * interaction rules, so "Acetaminophen" and "Pantoprazole sodium" meet rules
 * written against "paracetamol" and "pantoprazole".
 */

// Counter-ion and hydration words that are not part of the parent moiety.
// 'sulfate', 'chloride', 'citrate' etc. are deliberately absent: stripping them
// would turn "ferrous sulfate" into "ferrous". The sulfate and ester forms that
// do need merging are listed explicitly in ALIASES instead.
const STRIP = new Set([
  'hydrochloride', 'dihydrochloride', 'hydrobromide', 'sodium', 'potassium',
  'besylate', 'besilate', 'maleate', 'fumarate', 'tartrate', 'succinate',
  'bisulfate', 'bisulphate', 'mesylate',
  'hyclate', 'tromethamine', 'micronized',
  'anhydrous', 'dihydrate', 'monohydrate', 'trihydrate', 'hydrate',
])

// A strip word that would leave only one of these is part of the drug's name,
// not a counter-ion ("ferrous fumarate" is not "ferrous", "chloral hydrate" is
// not "chloral").
const NOT_A_MOIETY = new Set([
  'ferrous', 'ferric', 'iron', 'lithium', 'dimethyl', 'chloral',
  'zinc', 'magnesium', 'calcium', 'copper', 'aluminium', 'aluminum',
  'sodium', 'potassium',
])

// CDCI uses INN/USAN names; the seed data and rules use the common Indian name,
// and a few salt or ester forms must merge with their parent moiety.
const ALIASES = new Map([
  ['acetaminophen', 'paracetamol'],
  ['clavulanate', 'clavulanic acid'],
  ['cholecalciferol', 'vitamin d3'],
  ['ferrous sulfate', 'ferrous sulphate'],
  ['serrapeptase', 'serratiopeptidase'],
  ['prednisolone acetate', 'prednisolone'],
  ['diclofenac diethylammonium', 'diclofenac'],
  ['valproic acid', 'valproate'],
  ['magnesium valproate', 'valproate'],
  ['terbutaline sulfate', 'terbutaline'],
  ['amikacin sulfate', 'amikacin'],
  ['hydroxychloroquine sulfate', 'hydroxychloroquine'],
  ['methylprednisolone acetate', 'methylprednisolone'],
  ['estradiol valerate', 'estradiol'],
  ['tenofovir disoproxil', 'tenofovir'],
  ['sevelamer carbonate', 'sevelamer'],
])

export function canonicalSaltName(rawBase) {
  const words = String(rawBase ?? '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
  while (
    words.length > 1 &&
    STRIP.has(words[words.length - 1]) &&
    !(words.length === 2 && NOT_A_MOIETY.has(words[0]))
  ) {
    words.pop()
  }
  const name = words.join(' ')
  return ALIASES.get(name) ?? name
}
