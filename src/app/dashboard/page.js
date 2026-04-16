'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import PatientCard from '@/components/patient-card'
import AddPatientModal from '@/components/add-patient-modal'
import UploadBox from '@/components/upload-box'
import CameraModal from '@/components/camera-modal'
import DocumentCard from '@/components/document-card'
import SearchBar from '@/components/search-bar'
import { cn } from '@/lib/utils'

const AVATAR_GRADIENTS = [
  'from-sky-400 to-teal-500',
  'from-violet-400 to-purple-500',
  'from-rose-400 to-pink-500',
  'from-amber-400 to-orange-500',
  'from-emerald-400 to-green-500',
]
function getGradient(name) {
  return AVATAR_GRADIENTS[name.charCodeAt(0) % AVATAR_GRADIENTS.length]
}

function SkeletonCard() {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-4 animate-pulse">
      <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-800 shrink-0" />
      <div className="flex-1 space-y-2">
        <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded-lg w-2/5" />
        <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-lg w-1/4" />
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const [authLoading, setAuthLoading] = useState(true)

  // Patients
  const [patients, setPatients] = useState([])
  const [patientsLoading, setPatientsLoading] = useState(true)
  const [fetchError, setFetchError] = useState(null)
  const [showAddModal, setShowAddModal] = useState(false)

  // Selection + upload
  const [selectedPatient, setSelectedPatient] = useState(null)
  const [uploadFile, setUploadFile] = useState(null)
  const [showCamera, setShowCamera] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  // Documents
  const [documents, setDocuments] = useState([])
  const [docsLoading, setDocsLoading] = useState(false)
  const [docsError, setDocsError] = useState(null)

  // Search
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState(null)
  const searchTimerRef = useRef(null)
  const lastQueryRef = useRef('')

  // Toast
  const [toast, setToast] = useState(null)

  const fetchPatients = useCallback(async () => {
    setPatientsLoading(true)
    setFetchError(null)
    const { data, error } = await supabase
      .from('patients')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) {
      setFetchError(error.message)
    } else {
      setPatients(data || [])
    }
    setPatientsLoading(false)
  }, [])

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) {
        router.replace('/login')
      } else {
        setAuthLoading(false)
        fetchPatients()
      }
    })
  }, [router, fetchPatients])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.replace('/login')
  }

  function handlePatientAdded() {
    fetchPatients()
    triggerToast('Patient added successfully')
  }

  function triggerToast(message) {
    setToast(message)
    setTimeout(() => setToast(null), 3000)
  }

  async function handleDeletePatient(patientId) {
    const { error } = await supabase.from('patients').delete().eq('id', patientId)
    if (error) {
      triggerToast('Failed to delete patient')
      return
    }
    if (selectedPatient?.id === patientId) {
      setSelectedPatient(null)
      setUploadFile(null)
      setDocuments([])
      setSearchQuery('')
      setSearchResults([])
      lastQueryRef.current = ''
    }
    setPatients((prev) => prev.filter((p) => p.id !== patientId))
    triggerToast('Patient deleted')
  }

  function handleSelectPatient(patient) {
    setSelectedPatient((prev) => (prev?.id === patient.id ? null : patient))
    setUploadFile(null)
    setSearchQuery('')
    setSearchResults([])
    setSearchError(null)
    lastQueryRef.current = ''
  }

  function handleCameraCapture(file) {
    setUploadFile(file)
  }

  const fetchDocuments = useCallback(async (patientId) => {
    setDocsLoading(true)
    setDocsError(null)
    const { data, error } = await supabase
      .from('documents')
      .select('id, doc_type, title, doctor, date, summary, created_at')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
    if (error) {
      setDocsError(error.message)
    } else {
      setDocuments(data || [])
    }
    setDocsLoading(false)
  }, [])

  useEffect(() => {
    if (selectedPatient) {
      fetchDocuments(selectedPatient.id)
    } else {
      setDocuments([])
      setDocsError(null)
    }
  }, [selectedPatient, fetchDocuments])

  // ── Debounced semantic search ──────────────────────────────────────────────
  useEffect(() => {
    if (!selectedPatient) return

    clearTimeout(searchTimerRef.current)

    if (!searchQuery.trim()) {
      setSearchResults([])
      setSearchError(null)
      lastQueryRef.current = ''
      return
    }

    searchTimerRef.current = setTimeout(async () => {
      const trimmed = searchQuery.trim()
      if (trimmed === lastQueryRef.current) return
      lastQueryRef.current = trimmed

      setIsSearching(true)
      setSearchError(null)
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const token = session?.access_token
        if (!token) { router.replace('/login'); return }

        const res = await fetch('/api/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ query: trimmed, patient_id: selectedPatient.id }),
        })

        const json = await res.json()
        if (!res.ok) {
          setSearchError(json.error || 'Search failed')
          setSearchResults([])
        } else {
          setSearchResults(json.results || [])
        }
      } catch (err) {
        setSearchError('Search failed: ' + err.message)
        setSearchResults([])
      } finally {
        setIsSearching(false)
      }
    }, 300)

    return () => clearTimeout(searchTimerRef.current)
  }, [searchQuery, selectedPatient, router])

  async function handleUpload() {
    if (!uploadFile || !selectedPatient) return
    setIsUploading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const token = session?.access_token
      if (!token) { router.replace('/login'); return }

      const form = new FormData()
      form.append('file', uploadFile)
      form.append('patient_id', selectedPatient.id)

      const res = await fetch('/api/process-document', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      })

      const json = await res.json()

      if (!res.ok) {
        triggerToast(json.error || 'Upload failed')
        return
      }

      setUploadFile(null)
      fetchDocuments(selectedPatient.id)
      triggerToast(
        `${json.doc_type === 'prescription' ? 'Prescription' : 'Report'} processed successfully`
      )
    } catch (err) {
      triggerToast('Upload failed: ' + err.message)
    } finally {
      setIsUploading(false)
    }
  }

  if (authLoading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <svg className="animate-spin h-8 w-8 text-sky-500" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
        </svg>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 px-4 py-10 pb-28 sm:pb-10">
      <div className="max-w-2xl mx-auto space-y-10">

        {/* ── App nav ───────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-sky-500">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
              </svg>
            </div>
            <span className="text-lg font-semibold text-slate-900 dark:text-slate-50">FamilyDoc</span>
          </div>
          <button
            onClick={handleSignOut}
            className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors duration-150 cursor-pointer"
          >
            Sign out
          </button>
        </div>

        {/* ── Patients section ─────────────────────────────── */}
        <section aria-labelledby="patients-heading">
          <div className="flex items-center justify-between mb-5">
            <h1 id="patients-heading" className="text-2xl font-bold text-slate-900 dark:text-slate-50">
              Patients
            </h1>
            <button
              onClick={() => setShowAddModal(true)}
              className="hidden sm:inline-flex items-center gap-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium px-4 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Add Patient
            </button>
          </div>

          {/* Loading */}
          {patientsLoading && (
            <div className="space-y-3">
              <SkeletonCard />
              <SkeletonCard />
              <SkeletonCard />
            </div>
          )}

          {/* Error */}
          {!patientsLoading && fetchError && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-4 text-sm text-red-600 dark:text-red-400 flex items-start gap-3"
            >
              <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{fetchError}</span>
            </motion.div>
          )}

          {/* Empty state */}
          {!patientsLoading && !fetchError && patients.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center shadow-sm"
            >
              <div className="w-14 h-14 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mx-auto mb-4">
                <svg className="w-7 h-7 text-sky-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <p className="text-slate-500 dark:text-slate-400 text-sm mb-5">No patients added yet</p>
              <button
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium px-5 py-2.5 rounded-xl transition-colors duration-150 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                Add your first patient
              </button>
            </motion.div>
          )}

          {/* Patient list — selectable */}
          {!patientsLoading && !fetchError && patients.length > 0 && (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                Tap a patient to select them for document upload
              </p>
              <div className="space-y-3">
                {patients.map((patient, i) => (
                  <PatientCard
                    key={patient.id}
                    patient={patient}
                    index={i}
                    isSelected={selectedPatient?.id === patient.id}
                    onSelect={() => handleSelectPatient(patient)}
                    onDelete={handleDeletePatient}
                  />
                ))}
              </div>
            </>
          )}
        </section>

        {/* ── Upload Document section ───────────────────────── */}
        {!patientsLoading && !fetchError && patients.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            aria-labelledby="upload-heading"
          >
            {/* Section header */}
            <div className="flex items-center justify-between mb-4">
              <h2 id="upload-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                Upload Document
              </h2>

              {/* Selected patient chip */}
              <AnimatePresence>
                {selectedPatient && (
                  <motion.div
                    key="patient-chip"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.15 }}
                    className="flex items-center gap-2 bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 rounded-xl pl-2 pr-1 py-1"
                  >
                    {/* Mini avatar */}
                    {selectedPatient.avatar_url ? (
                      <img
                        src={selectedPatient.avatar_url}
                        alt={selectedPatient.name}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                    ) : (
                      <div
                        className={cn(
                          'w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-semibold select-none bg-linear-to-br',
                          getGradient(selectedPatient.name)
                        )}
                      >
                        {selectedPatient.name[0].toUpperCase()}
                      </div>
                    )}
                    <span className="text-xs font-medium text-sky-700 dark:text-sky-300 max-w-25 truncate">
                      {selectedPatient.name}
                    </span>
                    <button
                      onClick={() => { setSelectedPatient(null); setUploadFile(null) }}
                      className="w-5 h-5 flex items-center justify-center rounded-md text-sky-500 hover:text-sky-700 dark:hover:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-800/40 transition-colors duration-150 cursor-pointer"
                      aria-label="Deselect patient"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <UploadBox
              selectedPatient={selectedPatient}
              file={uploadFile}
              onFile={setUploadFile}
              onClearFile={() => setUploadFile(null)}
              onScanClick={() => setShowCamera(true)}
              onUpload={handleUpload}
              isUploading={isUploading}
            />
          </motion.section>
        )}

        {/* ── Documents section ─────────────────────────────── */}
        {!patientsLoading && !fetchError && patients.length > 0 && (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut', delay: 0.05 }}
            aria-labelledby="documents-heading"
          >
            {/* Section header */}
            <div className="flex items-center justify-between mb-4">
              <h2 id="documents-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                Documents
              </h2>
              {/* Count badge — adapts to search vs normal mode */}
              {selectedPatient && !searchQuery.trim() && documents.length > 0 && (
                <span className="text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-2.5 py-1 rounded-full">
                  {documents.length}
                </span>
              )}
              {selectedPatient && searchQuery.trim() && !isSearching && searchResults.length > 0 && (
                <span className="text-xs font-medium bg-teal-50 dark:bg-teal-900/30 text-teal-600 dark:text-teal-400 px-2.5 py-1 rounded-full">
                  {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
                </span>
              )}
            </div>

            {/* Search bar — shown whenever a patient is selected */}
            {selectedPatient && (
              <div className="mb-4">
                <SearchBar
                  value={searchQuery}
                  onChange={setSearchQuery}
                  isSearching={isSearching}
                />
              </div>
            )}

            {/* ── No patient selected ── */}
            {!selectedPatient && (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 text-center shadow-sm">
                <div className="w-11 h-11 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
                  <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Select a patient to view documents</p>
              </div>
            )}

            {/* ══ SEARCH MODE (query present) ══════════════════════════════ */}
            <AnimatePresence mode="wait">
              {selectedPatient && searchQuery.trim() && (
                <motion.div
                  key="search-results"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  {/* Searching spinner */}
                  {isSearching && (
                    <div className="space-y-3">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-start gap-3 animate-pulse">
                          <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                          <div className="flex-1 space-y-2 py-0.5">
                            <div className="flex justify-between gap-2">
                              <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded-lg w-2/5" />
                              <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded-full w-16" />
                            </div>
                            <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-lg w-1/3" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Search error */}
                  {!isSearching && searchError && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-4 text-sm text-red-600 dark:text-red-400 flex items-start gap-3"
                    >
                      <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>{searchError}</span>
                    </motion.div>
                  )}

                  {/* No results */}
                  {!isSearching && !searchError && searchResults.length === 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, ease: 'easeOut' }}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center shadow-sm"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center mx-auto mb-3">
                        <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                      </div>
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">No matching documents found</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">Try different keywords or clear the search</p>
                    </motion.div>
                  )}

                  {/* Search results list */}
                  {!isSearching && !searchError && searchResults.length > 0 && (
                    <div className="space-y-3">
                      {searchResults.map((result, i) => (
                        <DocumentCard
                          key={result.id}
                          document={result}
                          index={i}
                          similarity={result.similarity}
                        />
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {/* ══ NORMAL MODE (no query) ═══════════════════════════════════ */}
              {selectedPatient && !searchQuery.trim() && (
                <motion.div
                  key="document-list"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                >
                  {/* Loading skeletons */}
                  {docsLoading && (
                    <div className="space-y-3">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-start gap-3 animate-pulse">
                          <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                          <div className="flex-1 space-y-2 py-0.5">
                            <div className="flex justify-between gap-2">
                              <div className="h-3.5 bg-slate-200 dark:bg-slate-800 rounded-lg w-2/5" />
                              <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded-full w-16" />
                            </div>
                            <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded-lg w-1/3" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Fetch error */}
                  {!docsLoading && docsError && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                      className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-2xl p-4 text-sm text-red-600 dark:text-red-400 flex items-start gap-3"
                    >
                      <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span>{docsError}</span>
                    </motion.div>
                  )}

                  {/* Empty state */}
                  {!docsLoading && !docsError && documents.length === 0 && (
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, ease: 'easeOut' }}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center shadow-sm"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-900/30 flex items-center justify-center mx-auto mb-3">
                        <svg className="w-6 h-6 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">No documents uploaded yet</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">Upload your first medical document above</p>
                    </motion.div>
                  )}

                  {/* Document list */}
                  {!docsLoading && !docsError && documents.length > 0 && (
                    <div className="space-y-3">
                      {documents.map((doc, i) => (
                        <DocumentCard key={doc.id} document={doc} index={i} />
                      ))}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>
        )}

      </div>

      {/* ── Mobile FAB (add patient) ──────────────────────── */}
      <div className="sm:hidden fixed bottom-6 right-6 z-30">
        <button
          onClick={() => setShowAddModal(true)}
          className="w-14 h-14 bg-sky-500 hover:bg-sky-600 text-white rounded-2xl shadow-lg shadow-sky-500/25 flex items-center justify-center transition-colors duration-150 cursor-pointer"
          aria-label="Add patient"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
        </button>
      </div>

      {/* ── Modals ───────────────────────────────────────── */}
      <AddPatientModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSuccess={handlePatientAdded}
      />

      <CameraModal
        open={showCamera}
        onClose={() => setShowCamera(false)}
        onCapture={handleCameraCapture}
      />

      {/* ── Toast ────────────────────────────────────────── */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-24 sm:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-900 text-sm font-medium px-5 py-3 rounded-2xl shadow-lg whitespace-nowrap"
            role="status"
            aria-live="polite"
          >
            <svg className="w-4 h-4 text-teal-400 dark:text-teal-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  )
}
