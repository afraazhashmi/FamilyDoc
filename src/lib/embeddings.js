import { env, pipeline } from '@xenova/transformers'

// On Vercel the deployment filesystem is read-only, so the default cache
// location (inside node_modules) cannot be written. /tmp is the only writable
// path, and it survives between invocations on a warm instance — meaning the
// ~25 MB model is downloaded once per cold start instead of once per request.
if (process.env.VERCEL) {
  env.cacheDir = '/tmp/transformers-cache'
  env.allowLocalModels = false
}

// Singleton — keeps the model in memory between requests on the same
// Node.js process (dev hot-reload and production lambda warm starts).
let _embedder = null

async function getEmbedder() {
  if (!_embedder) {
    // Model is downloaded once (~25 MB) and cached on disk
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
