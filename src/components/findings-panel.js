import { Card, SeverityLabel } from '@/components/ui'
import { DISCLAIMER } from '@/components/attention-banner'

const TITLES = {
  duplicate_salt: 'Same ingredient in more than one medicine',
  interaction: 'Possible interaction',
  unverified_input: 'Not fully checked',
}

const NOT_COUNTED = { pending: 'waiting for your confirmation', unresolved: 'not identified', partial: 'checked without' }

/** The detailed version of the checks: what was found, why, and where it comes from. */
export default function FindingsPanel({ findings, notCounted = [] }) {
  return (
    <Card className="space-y-4 p-5">
      {findings.length === 0 && <p className="text-slate-700 dark:text-slate-200">No repeated ingredients or known interactions were found.</p>}

      <ul className="space-y-3">
        {findings.map((f, i) => (
          <li key={`${f.type}-${i}`} className="space-y-1.5 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityLabel severity={f.severity} />
              <span className="font-semibold text-slate-900 dark:text-slate-50">{TITLES[f.type] ?? 'Note'}</span>
            </div>
            {f.medications.length > 0 && <p className="font-medium text-slate-900 dark:text-slate-50">{f.medications.join(' + ')}</p>}
            <p className="text-slate-700 dark:text-slate-200">{f.mechanism}</p>
            <p className="text-slate-700 dark:text-slate-200">{f.advice}</p>
            {f.type !== 'unverified_input' && f.confidence < 0.8 && (
              <p className="text-sm font-medium text-amber-800 dark:text-amber-200">Based on contents that have not been checked against our medicine list.</p>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-400">Source: {f.sourceRef}</p>
          </li>
        ))}
      </ul>

      {notCounted.length > 0 && (
        <p className="text-slate-700 dark:text-slate-200">
          Not fully included: {notCounted.map(n => `${n.name} (${NOT_COUNTED[n.reason]}${n.detail ? ` ${n.detail}` : ''})`).join('; ')}.
        </p>
      )}

      <p className="border-t border-slate-200 pt-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">{DISCLAIMER}</p>
    </Card>
  )
}
