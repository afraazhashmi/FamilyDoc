'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/lib/utils'

// camera states
const S = { LOADING: 'loading', LIVE: 'live', CAPTURED: 'captured', ERROR: 'error' }

export default function CameraModal({ open, onClose, onCapture }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)

  const [camState, setCamState] = useState(S.LOADING)
  const [errorMsg, setErrorMsg] = useState(null)
  const [capturedSrc, setCapturedSrc] = useState(null)

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startCamera = useCallback(async () => {
    setCamState(S.LOADING)
    setErrorMsg(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setCamState(S.LIVE)
    } catch (err) {
      let msg = 'Could not access camera. Please try again.'
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        msg = 'Camera access denied. Allow camera permissions in your browser and try again.'
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        msg = 'No camera found on this device.'
      } else if (err.name === 'NotReadableError') {
        msg = 'Camera is in use by another app. Close it and try again.'
      }
      setErrorMsg(msg)
      setCamState(S.ERROR)
    }
  }, [])

  // Start/stop on open change
  useEffect(() => {
    if (open) {
      startCamera()
    } else {
      stopCamera()
      setCamState(S.LOADING)
      setCapturedSrc(null)
    }
    return stopCamera
  }, [open, startCamera, stopCamera])

  // ESC to close
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    if (open) {
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  function capture() {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    setCapturedSrc(canvas.toDataURL('image/jpeg', 0.92))
    stopCamera()
    setCamState(S.CAPTURED)
  }

  function retake() {
    setCapturedSrc(null)
    startCamera()
  }

  function usePhoto() {
    canvasRef.current.toBlob(
      (blob) => {
        const file = new File([blob], `scan-${Date.now()}.jpg`, { type: 'image/jpeg' })
        onCapture(file)
        onClose()
      },
      'image/jpeg',
      0.92
    )
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="camera-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 bg-black flex flex-col"
          role="dialog"
          aria-modal="true"
          aria-label="Camera scan"
        >
          {/* Top bar */}
          <div className="flex items-center justify-between px-5 pt-12 sm:pt-5 pb-4 shrink-0">
            <span className="text-white text-lg font-semibold">
              {camState === S.CAPTURED ? 'Is the photo clear?' : 'Hold steady and fill the frame'}
            </span>
            <button
              onClick={onClose}
              className="w-11 h-11 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition-colors duration-150 cursor-pointer"
              aria-label="Close camera"
            >
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Main viewport */}
          <div className="flex-1 relative flex items-center justify-center overflow-hidden">
            {/* Loading */}
            {camState === S.LOADING && (
              <div className="flex flex-col items-center gap-3">
                <svg className="animate-spin w-8 h-8 text-white/50" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
                </svg>
                <p className="text-white/50 text-sm">Starting camera…</p>
              </div>
            )}

            {/* Error */}
            {camState === S.ERROR && (
              <div className="flex flex-col items-center gap-5 px-8 text-center max-w-sm">
                <div className="w-16 h-16 rounded-2xl bg-red-500/20 flex items-center justify-center">
                  <svg className="w-8 h-8 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </div>
                <p className="text-white/70 text-sm leading-relaxed">{errorMsg}</p>
                <button
                  onClick={startCamera}
                  className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition-colors duration-150 cursor-pointer"
                >
                  Try again
                </button>
              </div>
            )}

            {/* Live video */}
            <video
              ref={videoRef}
              playsInline
              muted
              className={cn(
                'w-full h-full object-cover',
                camState !== S.LIVE && 'hidden'
              )}
              aria-label="Live camera preview"
            />

            {/* Captured preview */}
            {camState === S.CAPTURED && capturedSrc && (
              <motion.img
                key="captured-img"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.2 }}
                src={capturedSrc}
                alt="Captured document preview"
                className="w-full h-full object-contain"
              />
            )}

            {/* Viewfinder corners — only when live */}
            {camState === S.LIVE && (
              <div className="absolute inset-8 pointer-events-none" aria-hidden="true">
                {/* TL */}
                <div className="absolute top-0 left-0 w-8 h-8 border-t-2 border-l-2 border-white/50 rounded-tl-lg" />
                {/* TR */}
                <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-white/50 rounded-tr-lg" />
                {/* BL */}
                <div className="absolute bottom-0 left-0 w-8 h-8 border-b-2 border-l-2 border-white/50 rounded-bl-lg" />
                {/* BR */}
                <div className="absolute bottom-0 right-0 w-8 h-8 border-b-2 border-r-2 border-white/50 rounded-br-lg" />
              </div>
            )}
          </div>

          {/* Bottom controls */}
          <div className="px-6 pt-4 pb-12 sm:pb-6 flex flex-col items-center gap-4 shrink-0">
            {camState === S.LIVE && (
              <button
                onClick={capture}
                className="w-[72px] h-[72px] rounded-full bg-white hover:bg-white/90 flex items-center justify-center shadow-2xl transition-colors duration-150 cursor-pointer"
                aria-label="Capture photo"
              >
                <div className="w-[58px] h-[58px] rounded-full border-[3px] border-slate-400/40" />
              </button>
            )}

            {camState === S.CAPTURED && (
              <div className="flex w-full gap-3">
                <button
                  onClick={retake}
                  className="flex-1 min-h-14 px-4 rounded-xl bg-white/15 hover:bg-white/25 text-white text-lg font-semibold transition-colors duration-150 cursor-pointer"
                >
                  Retake
                </button>
                <button
                  onClick={usePhoto}
                  className="flex-1 min-h-14 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-lg font-semibold transition-colors duration-150 cursor-pointer"
                >
                  Use this photo
                </button>
              </div>
            )}
          </div>

          {/* Hidden canvas for frame capture */}
          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
