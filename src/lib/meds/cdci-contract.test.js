import { describe, it, expect, vi } from 'vitest'
import { resolveBrand } from './salt-resolver'
import { checkInteractions } from './interactions'

// The CDCI loader relies on two behaviours of the existing engine. These tests pin
// them so a later change cannot silently break the loaded data.

describe('cdci source contract', () => {
  it('carries the cdci source and its 0.95 confidence through an exact match', async () => {
    const brand = {
      id: 'b1',
      name: 'Azithral 500 mg oral tablet',
      source: 'cdci',
      confidence: 0.95,
      salts: [{ saltId: 's1', name: 'azithromycin', strengthMg: 500, maxDailyMg: null }],
    }
    const deps = {
      findExact: vi.fn().mockResolvedValue(brand),
      findSimilar: vi.fn(),
      resolveWithLLM: vi.fn(),
      cacheBrand: vi.fn(),
    }

    const r = await resolveBrand('Tab Azithral 500', deps)

    expect(deps.findExact).toHaveBeenCalledWith('azithral 500')
    expect(r.status).toBe('resolved')
    expect(r.source).toBe('cdci')
    expect(r.confidence).toBe(0.95)
  })

  it('still detects a duplicate salt that has no daily ceiling', () => {
    const salt = { saltId: 's-new', name: 'some new salt', strengthMg: 100, maxDailyMg: null }
    const med = (id, rawName) => ({
      id,
      rawName,
      resolutionSource: 'cdci',
      resolutionConfidence: 0.95,
      frequencyPerDay: 2,
      salts: [salt],
    })

    const [finding] = checkInteractions([med('m1', 'Brand A'), med('m2', 'Brand B')], [])

    expect(finding.type).toBe('duplicate_salt')
    expect(finding.severity).toBe('moderate')
    expect(finding.details.totalDailyMg).toBe(400)
    expect(finding.details.maxDailyMg).toBeNull()
    expect(finding.confidence).toBe(0.95)
  })
})
