'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { usePatient } from '@/components/patient-context'
import UploadBox from '@/components/upload-box'
import CameraModal from '@/components/camera-modal'
import DocumentCard from '@/components/document-card'
import SearchBar from '@/components/search-bar'
import { Button, Card, EmptyState, useToast } from '@/components/ui'

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      {[0, 1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />)}
    </div>
  )
}

/** One person's prescriptions and reports: add one, search them, open one. */
export default function DocumentsPage() {
  const { patient, patientId } = usePatient()
  const router = useRouter()
  const { toast, show } = useToast()

  const [file, setFile] = useState(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [uploading, setUploading] = useState(false)

  const [documents, setDocuments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState(null)
  const timer = useRef(null)
  const lastQuery = useRef('')

  const loadDocuments = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error: loadError } = await supabase
      .from('documents')
      .select('id, doc_type, title, doctor, date, summary, created_at')
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
    if (loadError) setError(loadError.message)
    else setDocuments(data ?? [])
    setLoading(false)
  }, [patientId])

  useEffect(() => { loadDocuments() }, [loadDocuments])

  // Debounced search over this person's documents.
  useEffect(() => {
    clearTimeout(timer.current)
    const trimmed = query.trim()
    if (!trimmed) {
      setResults([]); setSearchError(null); lastQuery.current = ''
      return
    }
    timer.current = setTimeout(async () => {
      if (trimmed === lastQuery.current) return
      lastQuery.current = trimmed
      setSearching(true)
      setSearchError(null)
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session?.access_token) { router.replace('/login'); return }
        const res = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
          body: JSON.stringify({ query: trimmed, patient_id: patientId }),
        })
        const json = await res.json()
        if (!res.ok) { setSearchError(json.error || 'Search did not work. Please try again.'); setResults([]) }
        else setResults(json.results ?? [])
      } catch {
        setSearchError('Search did not work. Please try again.')
        setResults([])
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => clearTimeout(timer.current)
  }, [query, patientId, router])

  async function upload() {
    if (!file) return
    setUploading(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) { router.replace('/login'); return }
      const form = new FormData()
      form.append('file', file)
      form.append('patient_id', patientId)
      const res = await fetch('/api/process-document', {
        method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` }, body: form,
      })
      const json = await res.json()
      if (!res.ok) { show(json.error || 'The upload did not work. Please try again.'); return }

      setFile(null)
      loadDocuments()
      const what = json.doc_type === 'prescription' ? 'Prescription' : 'Report'
      const meds = json.suggested_medications > 0
        ? ` ${json.suggested_medications} ${json.suggested_medications === 1 ? 'medicine was' : 'medicines were'} found. Please confirm ${json.suggested_medications === 1 ? 'it' : 'them'} under Medicines.`
        : ''
      show(`${what} added.${meds}`)
    } catch {
      show('The upload did not work. Please check your connection and try again.')
    } finally {
      setUploading(false)
    }
  }

  const searchingNow = query.trim().length > 0

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">Documents</h2>

      <Card className="p-5">
        <UploadBox
          file={file} onFile={setFile} onClearFile={() => setFile(null)}
          onScanClick={() => setCameraOpen(true)} onUpload={upload} isUploading={uploading}
        />
      </Card>

      {documents.length > 0 && <SearchBar value={query} onChange={setQuery} isSearching={searching} />}

      {loading && <ListSkeleton />}

      {!loading && error && (
        <Card className="space-y-3 p-6">
          <p role="alert" className="font-medium text-red-800 dark:text-red-200">We could not load the documents: {error}</p>
          <Button variant="secondary" onClick={loadDocuments}>Try again</Button>
        </Card>
      )}

      {!loading && !error && !searchingNow && documents.length === 0 && (
        <EmptyState icon="file" title="No documents yet">
          Add {patient.name}&apos;s prescriptions and lab reports above. We will read them and keep them together here.
        </EmptyState>
      )}

      {!loading && !error && !searchingNow && documents.length > 0 && (
        <div className="space-y-3">
          {documents.map((d, i) => <DocumentCard key={d.id} document={d} index={i} />)}
        </div>
      )}

      {searchingNow && (
        <div className="space-y-3" aria-live="polite">
          {searching && <ListSkeleton />}
          {!searching && searchError && <p role="alert" className="font-medium text-red-800 dark:text-red-200">{searchError}</p>}
          {!searching && !searchError && results.length === 0 && (
            <EmptyState icon="search" title="Nothing found">Try different words, or clear the search to see everything.</EmptyState>
          )}
          {!searching && !searchError && results.map((r, i) => (
            <DocumentCard key={r.id} document={r} index={i} similarity={r.similarity} />
          ))}
        </div>
      )}

      <CameraModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={setFile} />
      {toast}
    </div>
  )
}
