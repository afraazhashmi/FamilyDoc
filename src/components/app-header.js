'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { Icon } from '@/components/ui'
import ThemeToggle from '@/components/theme-toggle'

export function Logo({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-brand-700 text-white dark:bg-brand-400 dark:text-slate-950">
        <Icon name="heart" className="w-5 h-5" strokeWidth={2.2} />
      </span>
      <span className="text-xl font-bold text-slate-900 dark:text-slate-50">FamilyDoc</span>
    </span>
  )
}

/** The top bar of every signed-in page. */
export default function AppHeader() {
  const router = useRouter()

  async function signOut() {
    await supabase.auth.signOut()
    router.replace('/login')
  }

  return (
    <header className="flex items-center justify-between gap-2">
      <Link href="/dashboard" aria-label="FamilyDoc home" className="rounded-xl">
        <Logo />
      </Link>
      <div className="flex items-center gap-1">
        <ThemeToggle />
        <button
          type="button"
          onClick={signOut}
          className="inline-flex items-center gap-2 min-h-11 px-3 rounded-xl text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors duration-200 cursor-pointer"
        >
          <Icon name="logout" />
          <span className="hidden sm:inline text-sm font-medium">Sign out</span>
        </button>
      </div>
    </header>
  )
}
