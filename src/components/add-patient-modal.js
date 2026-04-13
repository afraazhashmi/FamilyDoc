'use client'

import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

export default function AddPatientModal({ open, onClose, onSuccess }) {
  const [name, setName] = useState('')
  const [relation, setRelation] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [nameError, setNameError] = useState(false)
  const nameRef = useRef(null)

  // Focus name input on open
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => nameRef.current?.focus(), 80)
      return () => clearTimeout(t)
    }
  }, [open])

  // Reset state on close
  useEffect(() => {
    if (!open) {
      setName('')
      setRelation('')
      setError(null)
      setNameError(false)
      setSubmitting(false)
    }
  }, [open])

  // ESC key to close
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    if (open) {
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  async function handleSubmit(e) {
    e.preventDefault()

    if (!name.trim()) {
      setNameError(true)
      nameRef.current?.focus()
      return
    }

    setSubmitting(true)
    setError(null)
    setNameError(false)

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      const { error: insertError } = await supabase.from('patients').insert({
        name: name.trim(),
        relation: relation.trim() || null,
        user_id: user.id,
      })

      if (insertError) {
        setError(insertError.message)
      } else {
        onSuccess()
        onClose()
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/40 dark:bg-black/60 backdrop-blur-sm z-40"
            onClick={onClose}
            aria-hidden="true"
          />

          {/* Modal panel */}
          <motion.div
            key="modal"
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="fixed inset-x-4 bottom-4 sm:inset-0 sm:flex sm:items-center sm:justify-center sm:p-4 z-50 pointer-events-none"
          >
            <div
              className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 pointer-events-auto"
              role="dialog"
              aria-modal="true"
              aria-labelledby="modal-title"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-slate-100 dark:border-slate-800">
                <h2
                  id="modal-title"
                  className="text-lg font-semibold text-slate-900 dark:text-slate-50"
                >
                  Add Patient
                </h2>
                <button
                  onClick={onClose}
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer"
                  aria-label="Close"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} noValidate className="px-6 py-5 space-y-4">
                {/* Server error */}
                {error && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3 text-sm text-red-600 dark:text-red-400">
                    {error}
                  </div>
                )}

                {/* Name */}
                <div>
                  <label
                    htmlFor="patient-name"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    ref={nameRef}
                    id="patient-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      if (nameError) setNameError(false)
                    }}
                    placeholder="e.g. John Smith"
                    disabled={submitting}
                    className={cn(
                      'w-full px-4 py-3 rounded-xl border text-sm',
                      'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 placeholder-slate-400',
                      'focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent',
                      'transition-colors duration-150 disabled:opacity-60',
                      nameError
                        ? 'border-red-400 dark:border-red-600'
                        : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                    )}
                  />
                  {nameError && (
                    <p className="mt-1.5 text-xs text-red-500">Name is required</p>
                  )}
                </div>

                {/* Relation */}
                <div>
                  <label
                    htmlFor="patient-relation"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Relation{' '}
                    <span className="text-slate-400 dark:text-slate-500 font-normal">(optional)</span>
                  </label>
                  <input
                    id="patient-relation"
                    type="text"
                    value={relation}
                    onChange={(e) => setRelation(e.target.value)}
                    placeholder="e.g. Father, Mother, Child"
                    disabled={submitting}
                    className={cn(
                      'w-full px-4 py-3 rounded-xl border text-sm',
                      'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-50 placeholder-slate-400',
                      'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600',
                      'focus:outline-none focus:ring-2 focus:ring-sky-500 focus:border-transparent',
                      'transition-colors duration-150 disabled:opacity-60'
                    )}
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors duration-150 cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 px-4 py-3 rounded-xl bg-sky-500 hover:bg-sky-600 disabled:bg-sky-400 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <>
                        <svg
                          className="animate-spin w-4 h-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8v8z"
                          />
                        </svg>
                        Saving…
                      </>
                    ) : (
                      'Save'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  )
}
