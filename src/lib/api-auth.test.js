import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }))
import { createClient } from '@supabase/supabase-js'
import { authenticate, ownsPatient } from './api-auth'

const req = authorization => ({ headers: { get: name => (name === 'authorization' ? authorization : null) } })

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://supabase.test')
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon')
  createClient.mockReset()
})

describe('authenticate', () => {
  it('returns null without a bearer token and never calls Supabase', async () => {
    expect(await authenticate(req(null))).toBeNull()
    expect(await authenticate(req('Basic abc'))).toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('returns null when the token is rejected', async () => {
    createClient.mockReturnValue({ auth: { getUser: async () => ({ data: { user: null }, error: { message: 'bad' } }) } })
    expect(await authenticate(req('Bearer nope'))).toBeNull()
  })

  it('returns the user and a client that carries the caller JWT', async () => {
    const user = { id: 'u1' }
    createClient
      .mockReturnValueOnce({ auth: { getUser: async () => ({ data: { user }, error: null }) } })
      .mockReturnValueOnce({ tag: 'user-client' })
    const auth = await authenticate(req('Bearer good-token'))
    expect(auth.user).toBe(user)
    expect(auth.client).toEqual({ tag: 'user-client' })
    expect(createClient.mock.calls[1][2]).toEqual({ global: { headers: { Authorization: 'Bearer good-token' } } })
  })
})

describe('ownsPatient', () => {
  const clientFor = data => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data, error: null }) }) }) }),
  })
  it('is true when RLS lets the caller see the patient', async () => {
    expect(await ownsPatient(clientFor({ id: 'p1' }), '00000000-0000-0000-0000-0000000000a1')).toBe(true)
  })
  it('is false when the patient is not visible, and for a non-uuid id', async () => {
    expect(await ownsPatient(clientFor(null), '00000000-0000-0000-0000-0000000000a1')).toBe(false)
    expect(await ownsPatient(clientFor({ id: 'p1' }), 'not-a-uuid')).toBe(false)
  })
})
