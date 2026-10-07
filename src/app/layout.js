import { Figtree } from 'next/font/google'
import './globals.css'
import RegisterSW from '../components/RegisterSW'

const figtree = Figtree({ subsets: ['latin'], variable: '--font-figtree', display: 'swap' })

export const metadata = {
  title: 'FamilyDoc',
  description: 'Your family health companion',
  icons: { apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'FamilyDoc', statusBarStyle: 'default' },
}

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0891b2' }

// Sets the theme before the first paint so there is no flash: a saved choice wins, otherwise the system.
const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||((t===null||t==='system')&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}})()`

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className={`${figtree.variable} font-sans bg-canvas text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-50`}>
        {children}
        <RegisterSW />
      </body>
    </html>
  )
}
