import { pipeline } from '@xenova/transformers'

// Singleton — keeps the model in memory between requests on the same
// Node.js process (dev hot-reload and production lambda warm starts).
let _embedder = null

async function getEmbedder() {
  if (!_embedder) {
    // Model is downloaded once (~25 MB) and cached in node_modules/.cache
    _embedder = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2')
  }
  return _embedder
}

/**
 * Generates a 384-dimensional embedding vector using all-MiniLM-L6-v2.
 * Runs fully locally — no API key required.
 *
 * NOTE: Your Supabase `documents.embedding` column must be `vector(384)`.
 *
 * @param {string} text
 * @returns {Promise<number[]>} 384-element float array
 */
export async function generateEmbedding(text) {
  const embed = await getEmbedder()
  const output = await embed(text.slice(0, 8000), {
    pooling: 'mean',
    normalize: true,
  })
  return Array.from(output.data)
}
