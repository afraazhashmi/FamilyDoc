/**
 * Database-backed dependencies for resolveBrand. No LLM: resolution is
 * exact match, then trigram similarity, then "unresolved". The two LLM deps
 * return null on purpose, so a medicine's salts can only ever come from our
 * catalogue.
 */

const BRAND_SALT_SELECT = 'strength_mg,unit,salts(id,name,max_daily_mg)'
const BRAND_SELECT = `id,name,normalized_name,manufacturer,source,confidence,brand_salts(${BRAND_SALT_SELECT})`

const num = v => (v == null ? null : Number(v))

export function toBrand(row) {
  return {
    id: row.id,
    name: row.name,
    normalizedName: row.normalized_name,
    manufacturer: row.manufacturer ?? null,
    source: row.source,
    confidence: Number(row.confidence),
    salts: (row.brand_salts ?? []).map(bs => ({
      saltId: bs.salts.id,
      name: bs.salts.name,
      strengthMg: num(bs.strength_mg),
      unit: bs.unit,
      maxDailyMg: num(bs.salts.max_daily_mg),
    })),
  }
}

export function makeDbDeps(client) {
  return {
    async findExact(normalized) {
      const { data, error } = await client
        .from('brands').select(BRAND_SELECT).eq('normalized_name', normalized).maybeSingle()
      if (error) throw new Error(error.message)
      return data ? toBrand(data) : null
    },

    async findSimilar(normalized) {
      const { data: matches, error } = await client.rpc('match_brands', { q: normalized, min_sim: 0.45, lim: 5 })
      if (error) throw new Error(error.message)
      if (!matches?.length) return []

      const { data: parts, error: partsError } = await client
        .from('brand_salts')
        .select(`brand_id,${BRAND_SALT_SELECT}`)
        .in('brand_id', matches.map(m => m.id))
      if (partsError) throw new Error(partsError.message)

      return matches.map(m => ({
        similarity: Number(m.similarity),
        brand: toBrand({ ...m, brand_salts: (parts ?? []).filter(p => p.brand_id === m.id) }),
      }))
    },

    resolveWithLLM: async () => null,
    cacheBrand: async () => null,
  }
}
