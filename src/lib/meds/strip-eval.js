import { normalizeBrandName } from './normalize'
import { printedSaltName, toMg, compareSalts } from './strip-verify'

/**
 * Scores one strip read against hand-labelled ground truth. Pure. This is the
 * measurement behind the thesis claim about how often reading a strip and
 * checking it against the database works.
 */

export function scoreStrip(truth, printed, verification) {
  const brandRead =
    Boolean(printed.brandName) &&
    normalizeBrandName(printed.brandName).normalized === normalizeBrandName(truth.brand).normalized

  const printedSalts = printed.composition
    .map(c => ({ name: printedSaltName(c.salt), strengthMg: toMg(c.strength, c.unit) }))
    .filter(s => s.name)
  const truthSalts = truth.salts.map(s => ({ name: printedSaltName(s.name), strengthMg: s.mg ?? null }))
  // A salt whose strength is printed on the strip is only "read" if its strength was read too;
  // compareSalts alone treats an unreadable (null) strength as agreement.
  const strengthsRead = truthSalts.every(
    t => t.strengthMg == null || printedSalts.some(p => p.name === t.name && p.strengthMg != null)
  )
  const compositionRead =
    printedSalts.length > 0 && strengthsRead && compareSalts(printedSalts, truthSalts).length === 0

  return {
    file: truth.file,
    readable: verification.outcome !== 'unreadable',
    brandRead,
    compositionRead,
    outcome: verification.outcome,
  }
}

const rate = (n, total) => (total === 0 ? 0 : Math.round((n / total) * 1000) / 1000)

export function summarise(scores) {
  const total = scores.length
  const count = pick => scores.filter(pick).length
  const outcomes = {}
  for (const s of scores) outcomes[s.outcome] = (outcomes[s.outcome] ?? 0) + 1

  return {
    total,
    readable: count(s => s.readable),
    brandRead: count(s => s.brandRead),
    compositionRead: count(s => s.compositionRead),
    outcomes,
    rates: {
      readable: rate(count(s => s.readable), total),
      brandRead: rate(count(s => s.brandRead), total),
      compositionRead: rate(count(s => s.compositionRead), total),
      verified: rate(count(s => s.outcome === 'verified'), total),
    },
  }
}
