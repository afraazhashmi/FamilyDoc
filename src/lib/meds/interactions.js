/**
 * Pure interaction engine.
 *
 * Takes a patient's active medications plus the interaction rule table and
 * returns findings. No database, no network, no clock.
 */

const SEVERITY_RANK = { major: 0, moderate: 1, minor: 2, info: 3 }

/** Medicines whose composition we actually know. */
function resolvedMeds(meds) {
  return meds.filter(m => m.resolutionSource !== 'unresolved' && m.salts?.length > 0)
}

/** A finding is only as trustworthy as its least trustworthy input. */
function minConfidence(meds) {
  return meds.reduce((lowest, m) => Math.min(lowest, m.resolutionConfidence ?? 0), 1)
}

function findDuplicateSalts(meds) {
  const bySalt = new Map()

  for (const m of meds) {
    for (const salt of m.salts) {
      if (!bySalt.has(salt.saltId)) bySalt.set(salt.saltId, { salt, entries: [] })
      bySalt.get(salt.saltId).entries.push({ med: m, salt })
    }
  }

  const findings = []

  for (const { salt, entries } of bySalt.values()) {
    // Distinct medicines only — one FDC listing a salt once is not a duplicate.
    const distinctMeds = [...new Set(entries.map(e => e.med.id))]
    if (distinctMeds.length < 2) continue

    const computable = entries.every(
      e => e.salt.strengthMg != null && e.med.frequencyPerDay != null
    )
    const totalDailyMg = computable
      ? entries.reduce((sum, e) => sum + e.salt.strengthMg * e.med.frequencyPerDay, 0)
      : null

    const maxDailyMg = salt.maxDailyMg ?? null
    const exceeds = totalDailyMg != null && maxDailyMg != null && totalDailyMg > maxDailyMg

    const contributing = entries.map(e => e.med)

    findings.push({
      type: 'duplicate_salt',
      severity: exceeds ? 'major' : 'moderate',
      salts: [salt.name],
      medications: contributing.map(m => m.rawName),
      mechanism: `${contributing.length} medicines each contain ${salt.name}.`,
      advice: exceeds
        ? `Combined ${salt.name} exceeds the usual daily maximum. Discuss with your doctor before taking these together.`
        : `These medicines both contain ${salt.name}. Mention this to your doctor.`,
      sourceRef: 'Composition analysis',
      confidence: minConfidence(contributing),
      details: { totalDailyMg, maxDailyMg },
    })
  }

  return findings
}

export function checkInteractions(meds, rules) {
  const known = resolvedMeds(meds ?? [])
  const findings = [...findDuplicateSalts(known)]

  return findings.sort((a, b) => {
    if (a.type === 'duplicate_salt' && b.type !== 'duplicate_salt') return -1
    if (b.type === 'duplicate_salt' && a.type !== 'duplicate_salt') return 1
    return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
  })
}
