'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { useRequireUser } from '@/lib/use-require-user'
import AppHeader from '@/components/app-header'
import PatientTabs from '@/components/patient-tabs'
import { PatientProvider } from '@/components/patient-context'
import { Avatar, Button, Card, Icon, IconButton, Sheet, Spinner } from '@/components/ui'

/** Everything under /patients/[id] shares this: the person's name, a menu, and the three tabs. */
export default function PatientLayout({ children }) {
  const { id: patientId } = useParams()
  const router = useRouter()
  const ready = useRequireUser()

  const [patient, setPatient] = useState(null)
  const [state, setState] = useState('loading') // loading | ready | missing
  const [menuOpen, setMenuOpen] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState('')

  useEffect(() => {
    if (!ready) return
    let alive = true
    supabase.from('patients').select('*').eq('id', patientId).maybeSingle().then(({ data }) => {
      if (!alive) return
      setPatient(data)
      setState(data ? 'ready' : 'missing')
    })
    return () => { alive = false }
  }, [ready, patientId])

  async function removePerson() {
    setRemoving(true)
    setRemoveError('')
    const { error } = await supabase.from('patients').delete().eq('id', patientId)
    if (error) {
      setRemoveError('We could not remove them. Please try again.')
      setRemoving(false)
      return
    }
    router.replace('/dashboard')
  }

  if (!ready || state === 'loading') {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8 text-brand-700 dark:text-brand-300" />
      </main>
    )
  }

  if (state === 'missing') {
    return (
      <main className="min-h-screen px-4 pt-8">
        <div className="mx-auto max-w-xl space-y-4">
          <Card className="space-y-3 p-6">
            <p className="text-lg font-semibold">We could not find that person.</p>
            <p className="text-slate-600 dark:text-slate-300">They may have been removed, or this link is not for your account.</p>
            <Button as={Link} href="/dashboard">Back to your family</Button>
          </Card>
        </div>
      </main>
    )
  }

  return (
    <PatientProvider value={{ patient, patientId }}>
      <main className="min-h-screen px-4 pb-28 pt-5 sm:pb-16 sm:pt-8">
        <div className="mx-auto max-w-3xl space-y-6">
          <AppHeader />

          <div>
            <Link href="/dashboard" className="inline-flex min-h-11 items-center gap-1 rounded-xl pr-3 font-medium text-brand-800 hover:underline dark:text-brand-300">
              <Icon name="chevronLeft" /> Your family
            </Link>
            <div className="mt-1 flex items-center gap-4">
              <Avatar name={patient.name} src={patient.avatar_url} size="lg" />
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-50">{patient.name}</h1>
                {patient.relation && <p className="text-lg text-slate-600 dark:text-slate-300">{patient.relation}</p>}
              </div>
              <IconButton label="More options" icon="more" onClick={() => setMenuOpen(true)} />
            </div>
          </div>

          <PatientTabs patientId={patientId} />

          {children}
        </div>
      </main>

      <Sheet open={menuOpen} onClose={() => { setMenuOpen(false); setRemoveError('') }} title={`Remove ${patient.name}?`}
        footer={(
          <div className="flex gap-3">
            <Button variant="secondary" size="lg" className="flex-1" onClick={() => setMenuOpen(false)} disabled={removing}>Keep them</Button>
            <Button variant="danger" size="lg" className="flex-1" onClick={removePerson} loading={removing}>
              {removing ? 'Removing…' : 'Yes, remove'}
            </Button>
          </div>
        )}
      >
        <p className="text-slate-700 dark:text-slate-200">
          This also removes all of {patient.name}&apos;s medicines and documents. This cannot be undone.
        </p>
        {removeError && <p role="alert" className="font-medium text-red-800 dark:text-red-200">{removeError}</p>}
      </Sheet>
    </PatientProvider>
  )
}
