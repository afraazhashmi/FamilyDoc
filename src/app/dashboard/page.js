'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { useRequireUser } from '@/lib/use-require-user'
import { todayInIndia } from '@/lib/dates'
import { summarisePeople } from '@/lib/ui-helpers'
import AppHeader from '@/components/app-header'
import AddPersonSheet from '@/components/add-person-sheet'
import { Avatar, Button, Card, EmptyState, Icon, Spinner, useToast } from '@/components/ui'

function PersonCard({ person, summary, index }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut', delay: Math.min(index, 8) * 0.05 }}
    >
      <Link
        href={`/patients/${person.id}`}
        className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-all duration-200 hover:border-brand-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-brand-700"
      >
        <Avatar name={person.name} src={person.avatar_url} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold text-slate-900 dark:text-slate-50">{person.name}</p>
          {person.relation && <p className="truncate text-slate-600 dark:text-slate-300">{person.relation}</p>}
          <p className="mt-1 text-slate-700 dark:text-slate-200">{summary?.line ?? ' '}</p>
          {summary?.pending > 0 && (
            <p className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-amber-800 dark:text-amber-200">
              <Icon name="info" className="w-4 h-4" /> Needs your confirmation
            </p>
          )}
        </div>
        <Icon name="chevronRight" className="w-6 h-6 text-slate-400 transition-colors duration-200 group-hover:text-brand-700 dark:group-hover:text-brand-300" />
      </Link>
    </motion.div>
  )
}

function SkeletonCard() {
  return (
    <div className="flex animate-pulse items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="h-16 w-16 rounded-full bg-slate-200 dark:bg-slate-800" />
      <div className="flex-1 space-y-2">
        <div className="h-5 w-2/5 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-3/5 rounded bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  )
}

export default function PeoplePage() {
  const ready = useRequireUser()
  const { toast, show } = useToast()

  const [people, setPeople] = useState([])
  const [summaries, setSummaries] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const [patients, meds, docs] = await Promise.all([
      supabase.from('patients').select('*').order('created_at', { ascending: true }),
      supabase.from('patient_medications').select('patient_id,status,start_date,end_date'),
      supabase.from('documents').select('patient_id'),
    ])
    if (patients.error) {
      setError(patients.error.message)
    } else {
      const list = patients.data ?? []
      setPeople(list)
      // A failure to count medicines or documents should not hide the people themselves.
      setSummaries(summarisePeople(list, meds.data ?? [], docs.data ?? [], todayInIndia()))
    }
    setLoading(false)
  }, [])

  useEffect(() => { if (ready) load() }, [ready, load])

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8 text-brand-700 dark:text-brand-300" />
      </main>
    )
  }

  return (
    <main className="min-h-screen px-4 pb-24 pt-5 sm:pt-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <AppHeader />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">Your family</h1>
            <p className="mt-1 text-lg text-slate-600 dark:text-slate-300">Choose someone to see their medicines and documents.</p>
          </div>
          <Button size="lg" onClick={() => setAdding(true)}>
            <Icon name="plus" /> Add a person
          </Button>
        </div>

        {loading && (
          <div className="grid gap-4 sm:grid-cols-2" aria-busy="true">
            <SkeletonCard /><SkeletonCard /><SkeletonCard />
          </div>
        )}

        {!loading && error && (
          <Card className="space-y-3 p-6">
            <p role="alert" className="font-medium text-red-800 dark:text-red-200">We could not load your family: {error}</p>
            <Button variant="secondary" onClick={load}>Try again</Button>
          </Card>
        )}

        {!loading && !error && people.length === 0 && (
          <EmptyState
            icon="users"
            title="Add the first person"
            action={<Button size="lg" onClick={() => setAdding(true)}><Icon name="plus" /> Add a person</Button>}
          >
            Keep a family member&apos;s medicines, reminders and medical documents in one place.
          </EmptyState>
        )}

        {!loading && !error && people.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            {people.map((p, i) => <PersonCard key={p.id} person={p} summary={summaries[p.id]} index={i} />)}
          </div>
        )}
      </div>

      <AddPersonSheet
        open={adding}
        onClose={() => setAdding(false)}
        onSuccess={name => { load(); show(`${name} was added`) }}
      />
      {toast}
    </main>
  )
}
