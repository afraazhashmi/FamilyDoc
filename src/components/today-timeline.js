import { CARD } from '@/components/med-ui'

const FOOD = { before: 'before food', after: 'after food', with: 'with food' }

export default function TodayTimeline({ schedule }) {
  const { doses = [], asNeeded = [], conflicts = [] } = schedule ?? {}
  if (doses.length === 0 && asNeeded.length === 0) return null

  return (
    <section className={`${CARD} p-4 space-y-3`}>
      <h2 className="font-semibold text-slate-900 dark:text-slate-50">Today</h2>
      <p className="text-xs text-slate-400">A suggested timetable from the schedule. Your own reminder times above may differ.</p>

      <ol className="space-y-2">
        {doses.map((d, i) => (
          <li key={`${d.medId}-${d.time}-${i}`} className="flex gap-3">
            <span className="w-14 shrink-0 text-sm font-mono text-sky-600 dark:text-sky-400">{d.time}</span>
            <div className="min-w-0">
              <p className="text-sm text-slate-900 dark:text-slate-50">
                {d.medication}
                {d.doseText && <span className="text-slate-500 dark:text-slate-400"> · {d.doseText}</span>}
                {d.foodRelation && <span className="text-slate-500 dark:text-slate-400"> · {FOOD[d.foodRelation]}</span>}
              </p>
              {d.shifted && d.reason && <p className="text-xs text-amber-700 dark:text-amber-300">{d.reason}</p>}
            </div>
          </li>
        ))}
      </ol>

      {asNeeded.length > 0 && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Only when needed: {asNeeded.map(a => a.medication).join(', ')}. These are not scheduled.
        </p>
      )}

      {conflicts.map((c, i) => (
        <p key={i} className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">
          {c.reason} Please ask your doctor how to space them.
        </p>
      ))}
    </section>
  )
}
