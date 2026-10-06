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
  it('falls back to a 422 with a plain message, keeping the provider\'s wording in the server log only', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = extractionError(new Error('weird provider detail'), '[scan]')
    expect(r.status).toBe(422)
    expect(r.body.error).not.toContain('weird')
    expect(r.body.error).not.toMatch(/document reader/i)
    expect(log).toHaveBeenCalled()
    expect(String(log.mock.calls[0].join(' '))).toContain('weird provider detail')
  })
})
