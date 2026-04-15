'use client'

import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'

// ── Shared primitives ─────────────────────────────────────────────────────────

function SectionCard({ title, delay = 0, children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut', delay }}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">{title}</h3>
      </div>
      <div className="p-5">{children}</div>
    </motion.div>
  )
}

function Field({ label, value }) {
  if (!value) return null
  return (
    <div>
      <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-0.5">
        {label}
      </p>
      <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{value}</p>
    </div>
  )
}

// ── Prescription view ─────────────────────────────────────────────────────────

function PrescriptionView({ data }) {
  const {
    patient_name, doctor_name, age, hospital,
    issue, diagnosis, medications, tests,
  } = data

  const hasMeds  = Array.isArray(medications) && medications.length > 0
  const hasTests = Array.isArray(tests)       && tests.length > 0

  return (
    <div className="space-y-4">
      {/* Patient details */}
      <SectionCard title="Patient Details" delay={0.1}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Field label="Patient"  value={patient_name} />
          <Field label="Age"      value={age} />
          <Field label="Doctor"   value={doctor_name} />
          <Field label="Hospital" value={hospital} />
        </div>

        {(issue || diagnosis) && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <Field label="Issue / Complaint" value={issue} />
            <Field label="Diagnosis"         value={diagnosis} />
          </div>
        )}
      </SectionCard>

      {/* Medications */}
      {hasMeds && (
        <SectionCard title={`Medications · ${medications.length}`} delay={0.15}>
          <div>
            {medications.map((med, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut', delay: 0.15 + i * 0.05 }}
                className="flex items-center justify-between py-3 border-b border-slate-100 dark:border-slate-800 last:border-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-2 h-2 rounded-full bg-emerald-400 dark:bg-emerald-500 shrink-0" />
                  <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                    {med.name}
                  </span>
                </div>
                {med.dosage && (
                  <span className="ml-3 text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2.5 py-1 rounded-full shrink-0">
                    {med.dosage}
                  </span>
                )}
              </motion.div>
            ))}
          </div>
        </SectionCard>
      )}

      {/* Tests ordered */}
      {hasTests && (
        <SectionCard title="Tests Ordered" delay={0.2}>
          <div>
            {tests.map((test, i) => {
              const label = typeof test === 'string' ? test : test?.name ?? String(test)
              return (
                <div
                  key={i}
                  className="flex items-center gap-2.5 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0"
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                  <span className="text-sm text-slate-700 dark:text-slate-300">{label}</span>
                </div>
              )
            })}
          </div>
        </SectionCard>
      )}
    </div>
  )
}

// ── Report view ───────────────────────────────────────────────────────────────

function diagnosisStyle(str) {
  if (!str) return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
  const d = str.toLowerCase()
  if (d.includes('normal') || d.includes('negative') || d.includes('within'))
    return 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400'
  if (d.includes('high') || d.includes('elevated') || d.includes('abnormal') || d.includes('positive'))
    return 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
  if (d.includes('low') || d.includes('deficient'))
    return 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400'
  return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
}

function ReportView({ data }) {
  const { lab_name, patient_name, technician_name, tests } = data
  const hasTests = Array.isArray(tests) && tests.length > 0

  return (
    <div className="space-y-4">
      {/* Lab info */}
      <SectionCard title="Lab Details" delay={0.1}>
        <div className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Field label="Lab"         value={lab_name} />
          <Field label="Patient"     value={patient_name} />
          <Field label="Technician"  value={technician_name} />
        </div>
      </SectionCard>

      {/* Test results table */}
      {hasTests && (
        <SectionCard title={`Test Results · ${tests.length}`} delay={0.15}>
          {/* Horizontal scroll on mobile */}
          <div className="overflow-x-auto -mx-5">
            <table className="w-full min-w-[480px]">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="text-left text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide py-2 pl-5 pr-3">
                    Test
                  </th>
                  <th className="text-left text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide py-2 px-3">
                    Baseline
                  </th>
                  <th className="text-left text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide py-2 px-3">
                    Result
                  </th>
                  <th className="text-left text-[11px] font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide py-2 pl-3 pr-5">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {tests.map((test, i) => (
                  <motion.tr
                    key={i}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.15 + i * 0.04 }}
                    className="border-b border-slate-100 dark:border-slate-800 last:border-0"
                  >
                    <td className="text-sm font-medium text-slate-800 dark:text-slate-200 py-3 pl-5 pr-3 align-top">
                      {test.name}
                    </td>
                    <td className="text-sm text-slate-500 dark:text-slate-400 py-3 px-3 align-top">
                      {test.baseline_value ?? '—'}
                    </td>
                    <td className="text-sm font-semibold text-slate-700 dark:text-slate-200 py-3 px-3 align-top">
                      {test.calculated_value ?? '—'}
                    </td>
                    <td className="py-3 pl-3 pr-5 align-top">
                      {test.diagnosis && (
                        <span className={cn(
                          'text-[11px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap',
                          diagnosisStyle(test.diagnosis)
                        )}>
                          {test.diagnosis}
                        </span>
                      )}
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  )
}

// ── Export ────────────────────────────────────────────────────────────────────

export default function DocumentStructuredData({ docType, extractedData }) {
  if (!extractedData) return null
  return docType === 'prescription'
    ? <PrescriptionView data={extractedData} />
    : <ReportView data={extractedData} />
}
