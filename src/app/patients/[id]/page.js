'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { fetchReview } from '@/lib/meds-client'
import { groupDosesByPeriod } from '@/lib/ui-helpers'
import { usePatient } from '@/components/patient-context'
import AttentionBanner, { DISCLAIMER } from '@/components/attention-banner'
import { Banner, Button, Card, EmptyState, Icon } from '@/components/ui'

const FOOD = { before: 'before food', after: 'after food', with: 'with food' }

function TimetableSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      {[0, 1].map(i => <div key={i} className="h-36 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />)}
    </div>
  )
}

/** Today: what needs a look, then the day's medicines grouped morning to night. */
export default function TodayPage() {
  const { patientId } = usePatient()
  const [review, setReview] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setReview(await fetchReview(patientId))
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [patientId])

  useEffect(() => { load() }, [load])

  const groups = useMemo(() => groupDosesByPeriod(review?.schedule?.doses), [review])
  const asNeeded = review?.schedule?.asNeeded ?? []
  const conflicts = review?.schedule?.conflicts ?? []
  const hasAnything = review && (review.checked > 0 || review.notCounted.length > 0 || asNeeded.length > 0)

  if (loading) return <TimetableSkeleton />

  if (error) {
    return (
      <Card className="space-y-3 p-6">
        <p role="alert" className="font-medium text-red-800 dark:text-red-200">We could not load today&apos;s medicines: {error}</p>
        <Button variant="secondary" onClick={load}>Try again</Button>
      </Card>
    )
  }

  if (!hasAnything) {
    return (
      <EmptyState
        icon="pill"
        title="No medicines yet"
        action={(
          <Button as={Link} href={`/patients/${patientId}/meds?add=1`} size="lg">
            <Icon name="plus" /> Add a medicine
          </Button>
        )}
      >
        Scan a medicine strip or search by name, and we will build a daily timetable and check for problems.
      </EmptyState>
    )
  }

  return (
    <div className="space-y-6">
      <AttentionBanner review={review} />

      {groups.length > 0 ? (
        <section aria-label="Today's timetable" className="space-y-4">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Today&apos;s medicines</h2>
          {groups.map(g => (
            <Card key={g.key} className="overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/50">
                <Icon name={g.key === 'morning' || g.key === 'afternoon' ? 'sun' : 'moon'} className="h-5 w-5 text-brand-700 dark:text-brand-300" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-50">{g.label}</h3>
              </div>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {g.doses.map((d, i) => (
                  <li key={`${d.medId}-${d.time}-${i}`} className="flex gap-4 px-5 py-4">
                    <span className="w-16 shrink-0 pt-0.5 text-lg font-bold tabular-nums text-brand-800 dark:text-brand-300">{d.time}</span>
                    <div className="min-w-0">
                      <p className="text-lg font-semibold text-slate-900 dark:text-slate-50">{d.medication}</p>
                      {(d.doseText || d.foodRelation) && (
                        <p className="text-slate-600 dark:text-slate-300">{[d.doseText, d.foodRelation && FOOD[d.foodRelation]].filter(Boolean).join(' · ')}</p>
                      )}
                      {d.shifted && d.reason && <p className="mt-1 text-sm font-medium text-amber-800 dark:text-amber-200">{d.reason}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </section>
      ) : (
        review.checked > 0 && (
          <Card className="p-5">
            <p className="text-slate-700 dark:text-slate-200">None of the medicines has a time of day yet. Add how often to each one and the timetable will appear here.</p>
          </Card>
        )
      )}

      {asNeeded.length > 0 && (
        <Card className="p-5">
          <h3 className="text-lg font-bold">Only when needed</h3>
          <p className="mt-1 text-slate-700 dark:text-slate-200">{asNeeded.map(a => a.medication).join(', ')}. These are not on the timetable.</p>
        </Card>
      )}

      {conflicts.map((c, i) => (
        <Banner key={i} level="warn" title="These cannot be spaced as advised">
          <p>{c.reason} Please ask your doctor how to space them.</p>
        </Banner>
      ))}

      <div className="flex flex-wrap gap-3">
        <Button as={Link} href={`/patients/${patientId}/meds?add=1`} size="lg"><Icon name="plus" /> Add a medicine</Button>
        <Button as={Link} href={`/patients/${patientId}/documents`} variant="secondary" size="lg"><Icon name="upload" /> Upload a document</Button>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-400">{DISCLAIMER}</p>
    </div>
  )
}
