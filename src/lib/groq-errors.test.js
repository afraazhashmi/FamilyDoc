import { describe, it, expect, vi } from 'vitest'
import { extractionError } from './groq-errors'

describe('extractionError', () => {
  it('turns a rate limit into a wait-and-retry message', () => {
    const r = extractionError({ status: 429, message: 'rate limit' })
    expect(r.status).toBe(429)
    expect(r.body.error).toMatch(/busy/i)
  })
  it('treats a retired model as a temporary outage, not the user\'s fault', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = extractionError({ status: 404, message: 'The model x does not exist or you do not have access' })
    expect(r.status).toBe(503)
    expect(r.body.error).toMatch(/temporarily unavailable/i)
  })
  it('falls back to a 422 carrying the message', () => {
    const r = extractionError(new Error('weird'))
    expect(r.status).toBe(422)
    expect(r.body.error).toContain('weird')
  })
})
