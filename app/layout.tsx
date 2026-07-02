import { Suspense } from 'react'
import type { Metadata } from 'next'
import './globals.css'
import PortfolioBar from '@/app/components/PortfolioBar'


export const metadata: Metadata = {
  title: 'GhostQA — Bug Hunter Agent',
  description: 'Agentic AI bug hunter: 6-step deep scan for UX, functional, accessibility, and performance bugs',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}><PortfolioBar /></Suspense>{children}<Suspense fallback={null}><PortfolioBar /></Suspense></body>
    </html>
  )
}
