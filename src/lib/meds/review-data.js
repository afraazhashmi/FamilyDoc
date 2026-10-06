import { indexSalts } from './review'
import { isUuid, MAX_BATCH } from './medication-input'

/**
 * Loads everything the review needs for one patient, using the caller's
 * client so row level security applies to the per-user table.
 */

const unique = list => [...new Set(list)]

const BRAND_SALT_SELECT = 'brand_id,strength_mg,unit,salts(id,name,max_daily_mg)'

function check({ error }, what) {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export async function loadMedData(client, patientId, { statuses = ['pending', 'active'], extraRows = [] } = {}) {
  const meds = await client
    .from('patient_medications').select('*')
    .eq('patient_id', patientId).in('status', statuses)
    .order('created_at', { ascending: true })
  check(meds, 'medications')
  const rows = meds.data ?? []

  const all = [...rows, ...extraRows]
  const brandIds = unique(all.map(r => r.brand_id).filter(Boolean))
  const customIds = unique(all.flatMap(r => (r.custom_composition ?? []).map(c => c.salt_id)))

  const empty = { data: [], error: null }
  const [brandSalts, customSalts, rules] = await Promise.all([
    brandIds.length ? client.from('brand_salts').select(BRAND_SALT_SELECT).in('brand_id', brandIds) : empty,
    customIds.length ? client.from('salts').select('id,name,max_daily_mg').in('id', customIds) : empty,
    client.from('interaction_rules').select('*'),
  ])
  check(brandSalts, 'brand salts')
  check(customSalts, 'salts')
  check(rules, 'interaction rules')

  return { rows, ...indexSalts(brandSalts.data, customSalts.data), rules: rules.data ?? [] }
}

/** Looks up the brands and salts a batch refers to, so the batch can be validated without trusting the client. */
export async function loadBatchLookups(client, items) {
  // One row past the cap is enough for prepareBatch to reject an oversized batch as a 400; looking up
  // every row of a huge body would turn it into a giant query and a 500.
  const list = (Array.isArray(items) ? items : []).slice(0, MAX_BATCH + 1)
  const brandIds = unique(list.map(i => i?.brand_id).filter(isUuid))
  const saltIds = unique(
    list.flatMap(i => (Array.isArray(i?.custom_composition) ? i.custom_composition.map(c => c?.salt_id) : [])).filter(isUuid)
  )

  const empty = { data: [], error: null }
  const [brands, salts] = await Promise.all([
    brandIds.length ? client.from('brands').select('id,source,confidence').in('id', brandIds) : empty,
    saltIds.length ? client.from('salts').select('id').in('id', saltIds) : empty,
  ])
  check(brands, 'brands')
  check(salts, 'salts')

  return {
    brandsById: new Map((brands.data ?? []).map(b => [b.id, b])),
    knownSaltIds: new Set((salts.data ?? []).map(s => s.id)),
  }
}
