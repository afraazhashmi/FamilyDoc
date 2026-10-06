// Groq errors reach the user as a raw blob otherwise. The free tier allows
// only ~1000 output tokens per minute, so a second request in quick succession
// legitimately fails and the user needs to know to simply wait.
export function extractionError(err, tag = '[groq]') {
  const status = err?.status ?? err?.response?.status
  const message = err?.message ?? String(err)

  if (status === 429 || /rate.?limit|too large for model|tokens per minute/i.test(message)) {
    return {
      body: { error: 'The document reader is busy right now. Please wait a minute and try again.' },
      status: 429,
    }
  }
  if (status === 404 || /does not exist or you do not have access/i.test(message)) {
    // The configured model was retired — the user cannot fix this, so say so
    // plainly rather than blaming their document.
    console.error(`${tag} model unavailable:`, message)
    return {
      body: { error: 'Document processing is temporarily unavailable. Please try again later.' },
      status: 503,
    }
  }
  // The provider's wording is for the server log, not for a family member.
  console.error(`${tag} extraction failed:`, message)
  return { body: { error: 'We could not read that file. Please try a clearer photo, or another file.' }, status: 422 }
}
