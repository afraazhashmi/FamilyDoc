import { normalizeBrandName } from '../normalize'
import { UNIT_PATTERN } from './parse-generic'

const STRENGTH_SOURCE = `\\s\\d[\\d,]*(?:\\.\\d+)?\\s*(?:${UNIT_PATTERN})(?=\\s|$)`

/**
 * Derives the match key and dose form from a CDCI brand name.
 *
 * CDCI brand names read "<Product> <strength(s)> <dose form>", e.g.
 * "Combiflam 400 mg + 325 mg oral tablet". People write "Combiflam 400", so the
 * key is the product plus its FIRST strength, passed through the same
 * normalizeBrandName the resolver applies to user input. That guarantees the
 * loader's keys and the resolver's lookups agree.
 *
 * @returns {{ key: string, form: string }}
 */
export function brandKey(brandName) {
  const name = String(brandName ?? '').trim()
  const matches = [...name.matchAll(new RegExp(STRENGTH_SOURCE, 'gi'))]

  if (matches.length === 0) {
    return { key: normalizeBrandName(name).normalized, form: '' }
  }

  const first = matches[0]
  const last = matches[matches.length - 1]

  const head = name.slice(0, first.index)
  const firstNumber = /\d[\d,]*(?:\.\d+)?/.exec(first[0])[0].replace(/,/g, '')
  const form = name
    .slice(last.index + last[0].length)
    .trim()
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')

  return { key: normalizeBrandName(`${head} ${firstNumber}`).normalized, form }
}
