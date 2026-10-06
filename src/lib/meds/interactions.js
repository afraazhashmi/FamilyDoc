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

    // Units taken per day: positional counts ('2-0-2' = 4) beat the dose-slot count.
    // As-needed medicines (0) have no knowable daily total, so they are treated as
    // unknown rather than as zero — otherwise an overdose risk reads as safe.
    const unitsOf = med => med.unitsPerDay ?? med.frequencyPerDay
    const computable = entries.every(
      e => e.salt.strengthMg != null && unitsOf(e.med) != null && unitsOf(e.med) > 0
    )
    const totalDailyMg = computable
      ? entries.reduce((sum, e) => sum + e.salt.strengthMg * unitsOf(e.med), 0)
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


function findRuleInteractions(meds, rules) {
  if (!rules?.length) return []

  const ruleByPair = new Map()
  for (const r of rules) ruleByPair.set(`${r.saltAId}|${r.saltBId}`, r)

  // saltId → the medicines delivering it
  const medsBySalt = new Map()
  for (const m of meds) {
    for (const salt of m.salts) {
      if (!medsBySalt.has(salt.saltId)) medsBySalt.set(salt.saltId, { salt, meds: [] })
      medsBySalt.get(salt.saltId).meds.push(m)
    }
  }

  const saltIds = [...medsBySalt.keys()]
  const findings = []

  for (let i = 0; i < saltIds.length; i++) {
    for (let j = i + 1; j < saltIds.length; j++) {
      // Canonical ordering must match the rule table's salt_a_id < salt_b_id constraint.
      const [a, b] = [saltIds[i], saltIds[j]].sort()
      const rule = ruleByPair.get(`${a}|${b}`)
      if (!rule) continue

      const entryA = medsBySalt.get(a)
      const entryB = medsBySalt.get(b)

      const involved = [...new Set([...entryA.meds, ...entryB.meds])]
      // Both salts coming from the same single product is a formulation choice,
      // not a prescribing conflict — don't warn about it.
      if (involved.length < 2) continue

      findings.push({
        type: 'interaction',
        severity: rule.severity,
        salts: [entryA.salt.name, entryB.salt.name],
        medications: involved.map(m => m.rawName),
        mechanism: rule.mechanism,
        advice: rule.clinicalAdvice,
        sourceRef: rule.sourceRef,
        confidence: minConfidence(involved),
        details: rule.separationHours != null
          ? { separationHours: rule.separationHours }
          : null,
      })
    }
  }

  return findings
}

function findUnverifiedInput(meds) {
  // A medicine marked resolved but carrying no salts was dropped from every check,
  // so it must be reported here rather than vanish silently.
  const noSalts = m => !m.salts || m.salts.length === 0
  const shaky = meds.filter(
    m => m.resolutionSource === 'unresolved' || m.resolutionSource === 'llm' ||
      m.resolutionSource === 'strip_printed' || noSalts(m)
  )
  if (shaky.length === 0) return []

  const unresolvedCount = shaky.filter(
    m => m.resolutionSource === 'unresolved' || noSalts(m)
  ).length
  // Medicines that were checked, but on a composition nobody has verified against the database.
  const unverifiedCount = shaky.length - unresolvedCount

  const reasons = []
  if (unresolvedCount > 0) reasons.push('Some medicines could not be identified, so they were left out of the checks above.')
  if (unverifiedCount > 0) {
    reasons.push('Some medicine compositions were read from the strip or identified automatically and have not been verified against the database.')
  }

  return [{
    type: 'unverified_input',
    severity: 'info',
    salts: [],
    medications: shaky.map(m => m.rawName),
    mechanism: reasons.join(' '),
    advice: 'Confirm these medicines so the checks above can include them.',
    sourceRef: 'Resolution status',
    confidence: 1,
    details: { unresolvedCount, total: shaky.length },
  }]
}

export function checkInteractions(meds, rules) {
  const all = meds ?? []
  const known = resolvedMeds(all)

  const findings = [
    ...findDuplicateSalts(known),
    ...findRuleInteractions(known, rules),
    ...findUnverifiedInput(all),
  ]

  return findings.sort((a, b) => {
    if (a.type === 'duplicate_salt' && b.type !== 'duplicate_salt') return -1
    if (b.type === 'duplicate_salt' && a.type !== 'duplicate_salt') return 1
    return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
  })
}
