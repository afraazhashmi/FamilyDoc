'use client'

import { Badge, Card } from '@/components/ui'
import { plainDosage } from '@/lib/meds/drafts'

function Section({ title, children }) {
  return (
    <Card className="overflow-hidden">
      <h3 className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-lg font-bold text-slate-900 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-50">{title}</h3>
      <div className="p-5">{children}</div>
    </Card>
  )
}

function Fact({ label, value }) {
  if (!value) return null
  return (
    <div>
      <dt className="text-sm text-slate-600 dark:text-slate-300">{label}</dt>
      <dd className="text-lg font-semibold text-slate-900 dark:text-slate-50">{value}</dd>
    </div>
  )
}

function PrescriptionView({ data }) {
  const { patient_name, doctor_name, age, hospital, issue, diagnosis, medications, tests } = data
  const hasMeds = Array.isArray(medications) && medications.length > 0
  const hasTests = Array.isArray(tests) && tests.length > 0

  return (
    <div className="space-y-4">
      <Section title="Who and why">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Fact label="Patient" value={patient_name} />
          <Fact label="Age" value={age} />
          <Fact label="Doctor" value={doctor_name} />
          <Fact label="Hospital" value={hospital} />
        </dl>
        {(issue || diagnosis) && (
          <dl className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <Fact label="Complaint" value={issue} />
            <Fact label="Diagnosis" value={diagnosis} />
          </dl>
        )}
      </Section>

      {hasMeds && (
        <Section title={`Medicines (${medications.length})`}>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {medications.map((med, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                <span className="text-lg font-semibold text-slate-900 dark:text-slate-50">{med.name}</span>
                {med.dosage && <Badge>{plainDosage(med.dosage)}</Badge>}
              </li>
            ))}
          </ul>
        </Section>
      )}

      {hasTests && (
        <Section title="Tests ordered">
          <ul className="space-y-2 text-lg text-slate-800 dark:text-slate-100">
            {tests.map((test, i) => <li key={i}>{typeof test === 'string' ? test : test?.name ?? String(test)}</li>)}
          </ul>
        </Section>
      )}
    </div>
  )
}

// The status is shown in words as well as colour, so it never depends on colour alone.
function statusTone(str) {
  const d = (str ?? '').toLowerCase()
  if (!d) return 'neutral'
  if (d.includes('normal') || d.includes('negative') || d.includes('within')) return 'good'
  if (d.includes('high') || d.includes('elevated') || d.includes('abnormal') || d.includes('positive')) return 'alert'
  if (d.includes('low') || d.includes('deficient')) return 'warn'
  return 'neutral'
}

function ReportView({ data }) {
  const { lab_name, patient_name, technician_name, tests } = data
  const hasTests = Array.isArray(tests) && tests.length > 0

  return (
    <div className="space-y-4">
      <Section title="The lab">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          <Fact label="Lab" value={lab_name} />
          <Fact label="Patient" value={patient_name} />
          <Fact label="Technician" value={technician_name} />
        </dl>
      </Section>

      {hasTests && (
        <Section title={`Test results (${tests.length})`}>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {tests.map((test, i) => (
              <li key={i} className="space-y-1 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-lg font-semibold text-slate-900 dark:text-slate-50">{test.name}</span>
                  {test.diagnosis && <Badge tone={statusTone(test.diagnosis)}>{test.diagnosis}</Badge>}
                </div>
                <p className="text-slate-700 dark:text-slate-200">
                  Result: <span className="font-semibold">{test.calculated_value ?? '—'}</span>
                  {test.baseline_value && <span className="text-slate-600 dark:text-slate-300"> · Usual range: {test.baseline_value}</span>}
                </p>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

export default function DocumentStructuredData({ docType, extractedData }) {
  if (!extractedData) return null
  return docType === 'prescription'
    ? <PrescriptionView data={extractedData} />
    : <ReportView data={extractedData} />
}
