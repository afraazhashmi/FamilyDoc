import { normalizeBrandName } from './normalize'

/**
 * Resolves a raw medicine name to a brand and its salt composition.
 *
 * Strategy, in order: exact match → trigram match → LLM fallback → unresolved.
 * All I/O arrives through `deps` so this module can be unit-tested without a
 * database or network, and so the API layer controls which client is used.
 */

export const AUTO_ACCEPT = 0.85
export const CANDIDATE_MIN = 0.45

function unresolved() {
  return {
    status: 'unresolved',
    source: 'unresolved',
    confidence: 0,
    brand: null,
    salts: [],
    candidate: null,
    similarity: null,
  }
}

function resolved(brand, source, confidence) {
  return {
    status: 'resolved',
    source,
    confidence,
    brand,
    salts: brand.salts ?? [],
    candidate: null,
    similarity: null,
  }
}

export async function resolveBrand(rawName, deps) {
  const { normalized, strength } = normalizeBrandName(rawName)
  if (!normalized) return unresolved()

  try {
    // 1. Exact match on the normalised key.
    const exact = await deps.findExact(normalized)
    if (exact) return resolved(exact, exact.source, exact.confidence)

    // 2. Trigram similarity.
    const candidates = (await deps.findSimilar(normalized)) ?? []
    const best = candidates.reduce(
      (top, c) => (top === null || c.similarity > top.similarity ? c : top),
      null
    )

    // A near-miss on strength ('Atorva 20' vs 'Atorva 10') is a different dose, so
    // it must never be auto-accepted: the wrong mg would flow into exposure maths.
    // The same goes for a query with no strength at all ('Alprocontin') matched to
    // a brand that carries one: other strengths of that brand may exist, and a
    // longer name clears the similarity threshold on one extra token.
    const brandStrength = best ? normalizeBrandName(best.brand.name).strength : null
    const strengthMismatch = Boolean(best) && strength != null &&
      brandStrength != null && brandStrength !== strength
    const strengthMissing = Boolean(best) && strength == null && brandStrength != null

    if (best && best.similarity >= AUTO_ACCEPT && !strengthMismatch && !strengthMissing) {
      // A fuzzy hit is never more trustworthy than the record it matched.
      const confidence = Math.min(best.similarity, best.brand.confidence ?? 1)
      return resolved(best.brand, best.brand.source, confidence)
    }

    if (best && best.similarity >= CANDIDATE_MIN) {
      return {
        status: 'needs_confirmation',
        source: 'unresolved',
        confidence: 0,
        brand: null,
        salts: [],
        candidate: best.brand,
        similarity: best.similarity,
        strengthMismatch,
        strengthMissing,
      }
    }

    // 3. LLM fallback, cached for everyone who follows.
    const guess = await deps.resolveWithLLM(rawName)
    if (!guess?.salts?.length) return unresolved()

    const cached = await deps.cacheBrand(guess.name ?? rawName, normalized, guess.salts)
    if (!cached) return unresolved()

    return resolved(cached, 'llm', 0.5)
  } catch {
    // A failed lookup must degrade to "we don't know", never to a guess.
    return unresolved()
  }
}
