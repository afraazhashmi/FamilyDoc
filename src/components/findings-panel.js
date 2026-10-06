import { CARD, SeverityChip } from '@/components/med-ui'

const TITLES = {
  duplicate_salt: 'Same ingredient in more than one medicine',
  interaction: 'Possible interaction',
  unverified_input: 'Not fully checked',
}

const NOT_COUNTED = { pending: 'waiting for your confirmation', unresolved: 'not identified', partial: 'checked without' }

export const DISCLAIMER =
  'For information only, not medical advice. Please talk to your doctor or pharmacist about anything here. FamilyDoc never tells you to start, stop or change a medicine.'

/** `medCount` is how many medicines were checked, so an empty list can say what "nothing found" covers. */
export default function FindingsPanel({ title = 'Checks', findings, notCounted = [], medCount = 0, loading, error }) {
  return (
    <section className={`${CARD} p-4 space-y-3`} aria-live="polite">
      <h2 className="font-semibold text-slate-900 dark:text-slate-50">{title}</h2>

      {loading && <p className="text-sm text-slate-400">Checking…</p>}
      {error && <p className="text-sm text-red-500">{error}</p>}

      {!loading && !error && findings.length === 0 && medCount > 0 && (
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No repeated ingredients or known interactions found among {medCount} {medCount === 1 ? 'medicine' : 'medicines'}.
          This only covers what is in our database, so it is not a guarantee.
        </p>
      )}
      {!loading && !error && medCount === 0 && findings.length === 0 && (
        <p className="text-sm text-slate-400">Add medicines to see checks here.</p>
      )}

      <ul className="space-y-3">
        {findings.map((f, i) => (
          <li key={`${f.type}-${i}`} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5">
            <div className="flex items-center gap-2">
              <SeverityChip severity={f.severity} />
              <span className="text-sm font-medium text-slate-900 dark:text-slate-50">{TITLES[f.type] ?? 'Note'}</span>
            </div>
            {f.medications.length > 0 && <p className="text-sm text-slate-700 dark:text-slate-200">{f.medications.join(' + ')}</p>}
            <p className="text-sm text-slate-600 dark:text-slate-300">{f.mechanism}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{f.advice}</p>
            {f.type !== 'unverified_input' && f.confidence < 0.8 && (
              <p className="text-xs text-amber-700 dark:text-amber-300">Based on a composition that has not been verified against the database.</p>
            )}
            <p className="text-xs text-slate-400">Source: {f.sourceRef}</p>
          </li>
        ))}
      </ul>

      {notCounted.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Not fully included in these checks: {notCounted.map(n => `${n.name} (${NOT_COUNTED[n.reason]}${n.detail ? ` ${n.detail}` : ''})`).join('; ')}.
        </p>
      )}

      <p className="text-xs text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-3">{DISCLAIMER}</p>
    </section>
  )
}
