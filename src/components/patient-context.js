'use client'

import { createContext, useContext } from 'react'

const PatientContext = createContext(null)

export const PatientProvider = PatientContext.Provider

/** The person whose pages are open: `{ patient, patientId }`. */
export function usePatient() {
  const value = useContext(PatientContext)
  if (!value) throw new Error('usePatient must be used inside a person page')
  return value
}
