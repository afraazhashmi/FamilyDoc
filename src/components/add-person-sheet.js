'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { Button, Field, Sheet, inputClass } from '@/components/ui'
import { cn } from '@/lib/utils'

const RELATIONS = ['Myself', 'Mother', 'Father', 'Spouse', 'Son', 'Daughter', 'Other']

/** Add a family member: a name, and optionally how they are related to you. */
export default function AddPersonSheet({ open, onClose, onSuccess }) {
  const [name, setName] = useState('')
  const [relation, setRelation] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [nameError, setNameError] = useState('')
  const nameRef = useRef(null)

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => nameRef.current?.focus(), 150)
      return () => clearTimeout(t)
    }
    setName(''); setRelation(''); setError(''); setNameError(''); setSubmitting(false)
  }, [open])

  async function submit(e) {
    e.preventDefault()
    if (!name.trim()) {
      setNameError('Please enter a name')
      nameRef.current?.focus()
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const { error: insertError } = await supabase.from('patients').insert({
        name: name.trim(), relation: relation.trim() || null, user_id: user.id,
      })
      if (insertError) {
        setError(insertError.message)
      } else {
        onSuccess(name.trim())
        onClose()
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add a person"
      footer={(
        <div className="flex gap-3">
          <Button variant="secondary" size="lg" className="flex-1" onClick={onClose} disabled={submitting}>Cancel</Button>
          <Button size="lg" className="flex-1" type="submit" form="add-person-form" loading={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </Button>
        </div>
      )}
    >
      <form id="add-person-form" onSubmit={submit} noValidate className="space-y-5">
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 text-red-900 ring-1 ring-inset ring-red-300 px-4 py-3 dark:bg-red-950 dark:text-red-100 dark:ring-red-800">{error}</p>
        )}

        <Field label="Name" htmlFor="person-name" error={nameError}>
          <input
            ref={nameRef} id="person-name" type="text" value={name} autoComplete="off"
            onChange={e => { setName(e.target.value); if (nameError) setNameError('') }}
            placeholder="e.g. Ayesha Khan" disabled={submitting} className={inputClass}
          />
        </Field>

        <Field label="How are they related to you? (optional)" htmlFor="person-relation">
          <input
            id="person-relation" type="text" value={relation} autoComplete="off"
            onChange={e => setRelation(e.target.value)}
            placeholder="e.g. Mother" disabled={submitting} className={inputClass}
          />
          <div className="flex flex-wrap gap-2 pt-1" role="group" aria-label="Quick choices">
            {RELATIONS.map(r => (
              <button
                key={r} type="button" onClick={() => setRelation(r)} disabled={submitting}
                aria-pressed={relation === r}
                className={cn(
                  'min-h-10 px-3.5 rounded-full text-sm font-medium border transition-colors duration-200 cursor-pointer',
                  relation === r
                    ? 'bg-brand-700 text-white border-brand-700 dark:bg-brand-400 dark:text-slate-950 dark:border-brand-400'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800'
                )}
              >
                {r}
              </button>
            ))}
          </div>
        </Field>
      </form>
    </Sheet>
  )
}
