import './globals.css'

export const metadata = {
  title: 'FamilyDoc',
  description: 'Your family health companion',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-50">
        {children}
      </body>
    </html>
  )
}
