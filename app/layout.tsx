import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'GhostQA — Bug Hunter Agent',
  description: 'Agentic AI bug hunter: 6-step deep scan for UX, functional, accessibility, and performance bugs',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  )
}
