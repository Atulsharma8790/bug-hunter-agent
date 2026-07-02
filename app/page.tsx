'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { ScanMode } from '@/lib/prompts'

const GHOST_EXAMPLE = `App: E-commerce checkout flow (React + Node.js backend)

Key flows:
- User browses products → adds to cart → proceeds to checkout
- Checkout: enter shipping address → select shipping method → enter payment → confirm order
- Account: login/register, order history, saved addresses
- Guest checkout allowed

Tech stack: React 18, Redux, Node.js REST API, Stripe for payments, PostgreSQL

Known context:
- Cart persists across sessions via localStorage
- Discount codes can be applied at checkout
- Multiple payment methods: credit card, PayPal, Apple Pay
- Address auto-complete via Google Places API
- Order confirmation email sent via SendGrid
- Mobile responsive, targeting iOS Safari and Chrome Android
- Accessibility requirement: WCAG 2.1 AA compliance`

const LIVE_EXAMPLE = 'https://example.com'

export default function Home() {
  const router = useRouter()

  const [passcode, setPasscode] = useState('')
  const [authed, setAuthed]     = useState(false)
  const [authErr, setAuthErr]   = useState('')
  const [checking, setChecking] = useState(false)

  const [mode, setMode]           = useState<ScanMode>('ghost')
  const [description, setDescription] = useState('')
  const [url, setUrl]             = useState('')
  const [scanning, setScanning]   = useState(false)
  const [scanErr, setScanErr]     = useState('')
  const [starting, setStarting]   = useState(false)
  const [uploadedFile, setUploadedFile] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function checkPasscode() {
    setChecking(true); setAuthErr('')
    const res = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode }) })
    if (res.ok) setAuthed(true); else setAuthErr('Incorrect passcode')
    setChecking(false)
  }

  async function handleFile(file: File) {
    setUploading(true)
    const text = await file.text()
    setDescription(text.slice(0, 50000))
    setUploadedFile(file.name)
    setUploading(false)
  }

  async function runScan() {
    if (!url.trim()) return
    setScanning(true); setScanErr('')
    const res = await fetch('/api/scan-url', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })
    const data = await res.json()
    if (res.ok) {
      setDescription(data.content)
      sessionStorage.setItem('bh_meta', JSON.stringify(data.meta))
    } else {
      setScanErr(data.error ?? 'Scan failed')
    }
    setScanning(false)
  }

  function startHunt() {
    const input = mode === 'live' ? description : description
    if (!input.trim()) return
    setStarting(true)
    sessionStorage.setItem('bh_input', input)
    sessionStorage.setItem('bh_mode', mode)
    router.push('/hunt')
  }

  const hasInput = description.trim().length > 0

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400 font-black text-lg">👻</div>
            <div>
              <h1 className="font-black text-white text-lg">GhostQA</h1>
              <p className="text-slate-500 text-xs">Bug Hunter Agent</p>
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
            <p className="text-slate-400 text-sm mb-4">Enter passcode to access</p>
            <input type="password" value={passcode} onChange={e => setPasscode(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && checkPasscode()} placeholder="Passcode"
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:border-red-500 transition-colors mb-3" />
            {authErr && <p className="text-red-400 text-xs mb-3">{authErr}</p>}
            <button onClick={checkPasscode} disabled={checking || !passcode}
              className="w-full bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-bold py-3 rounded-xl transition-colors">
              {checking ? 'Checking…' : 'Enter →'}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 px-6 py-4 flex items-center gap-3">
        <span className="text-xl">👻</span>
        <span className="font-black text-white">GhostQA</span>
        <span className="text-slate-500 text-sm">/ Bug Hunter Agent</span>
      </header>

      <main className="flex-1 max-w-3xl mx-auto w-full px-6 py-10">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-black text-white mb-2">Hunt the bugs before users do</h1>
          <p className="text-slate-400 text-sm">6-step AI hunt across UX, functional, accessibility, and performance — ghost mode or live scan.</p>
        </div>

        {/* Mode selector */}
        <div className="grid grid-cols-2 gap-3 mb-7">
          <button onClick={() => { setMode('ghost'); setDescription(''); setUrl(''); setUploadedFile(null) }}
            className={`rounded-xl border p-5 text-left transition-all ${mode === 'ghost' ? 'border-red-500/60 bg-red-500/10' : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'}`}>
            <p className="text-2xl mb-2">👻</p>
            <p className="font-black text-white">GhostScan</p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">Describe your app, paste user stories, HTML, or upload a file. AI hunts bugs using deep pattern knowledge — no URL needed.</p>
          </button>
          <button onClick={() => { setMode('live'); setDescription(''); setUrl(''); setUploadedFile(null) }}
            className={`rounded-xl border p-5 text-left transition-all ${mode === 'live' ? 'border-red-500/60 bg-red-500/10' : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'}`}>
            <p className="text-2xl mb-2">🌐</p>
            <p className="font-black text-white">LiveScan</p>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">Provide a URL — we fetch the live page, extract structure and metadata, then run the full bug hunt on real content.</p>
          </button>
        </div>

        {/* GhostScan input */}
        {mode === 'ghost' && (
          <div className="mb-6">
            <div className="flex items-center justify-between mb-3">
              <p className="text-slate-500 text-xs uppercase tracking-widest">App description / context</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setDescription(GHOST_EXAMPLE)}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-colors">
                  Load example
                </button>
                <button onClick={() => fileRef.current?.click()}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg transition-colors">
                  📂 Upload file
                </button>
              </div>
            </div>
            <input ref={fileRef} type="file" className="hidden" accept=".txt,.md,.html,.json,.yaml,.yml,.csv"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }} />
            {uploading && <p className="text-slate-500 text-sm mb-2">Reading file…</p>}
            {uploadedFile && (
              <div className="flex items-center gap-2 mb-2 text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                📄 {uploadedFile}
                <button onClick={() => { setUploadedFile(null); setDescription('') }} className="ml-auto text-slate-500 hover:text-slate-300">✕</button>
              </div>
            )}
            <textarea value={description} onChange={e => setDescription(e.target.value)}
              placeholder={`Describe your app in as much detail as possible:
- What it does and who uses it
- Key user flows (registration, checkout, search, etc.)
- Tech stack (React, Vue, mobile, etc.)
- Any known pain points or areas of concern
- Relevant business rules or edge cases

Or paste: HTML, user stories, feature specs, test plans, API docs…`}
              rows={12}
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl px-5 py-4 text-slate-200 placeholder-slate-600 text-sm focus:outline-none focus:border-red-500 transition-colors resize-none leading-relaxed"
            />
            <p className="text-slate-600 text-xs mt-2">More detail = deeper hunt. You can paste HTML, user stories, API specs — any context helps.</p>
          </div>
        )}

        {/* LiveScan input */}
        {mode === 'live' && (
          <div className="mb-6">
            <p className="text-slate-500 text-xs uppercase tracking-widest mb-3">Target URL</p>
            <div className="flex gap-3 mb-4">
              <input value={url} onChange={e => setUrl(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && runScan()}
                placeholder="https://yourapp.com or https://yourapp.com/checkout"
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:border-red-500 transition-colors text-sm" />
              <button onClick={runScan} disabled={scanning || !url.trim()}
                className="bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white px-5 py-3 rounded-xl transition-colors text-sm font-bold flex items-center gap-2 whitespace-nowrap">
                {scanning
                  ? <><span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full spin-slow" /> Scanning…</>
                  : '🔍 Scan Page'}
              </button>
            </div>
            {scanErr && <p className="text-red-400 text-sm mb-3 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{scanErr}</p>}

            {description && !scanErr && (
              <div className="bg-slate-900 border border-emerald-500/30 rounded-xl p-4 mb-4">
                <p className="text-emerald-400 text-xs font-bold mb-2">✓ Page scanned — ready to hunt</p>
                <pre className="text-slate-400 text-xs font-mono whitespace-pre-wrap leading-relaxed max-h-40 overflow-y-auto">{description.slice(0, 800)}{description.length > 800 ? '\n…' : ''}</pre>
              </div>
            )}

            {!description && (
              <div className="bg-slate-900/50 border border-slate-800 rounded-xl p-4 text-center">
                <p className="text-slate-600 text-sm">Enter a URL and click Scan Page to fetch live content, then run the full bug hunt</p>
                <button onClick={() => setUrl(LIVE_EXAMPLE)} className="text-xs text-slate-600 hover:text-slate-400 mt-2 underline">Try with example.com</button>
              </div>
            )}
          </div>
        )}

        <button onClick={startHunt} disabled={starting || !hasInput}
          className="w-full bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-black text-lg py-4 rounded-2xl transition-colors flex items-center justify-center gap-3">
          {starting
            ? <><span className="inline-block w-5 h-5 border-2 border-white/30 border-t-white rounded-full spin-slow" /> Deploying ghost…</>
            : <>👻 Start Bug Hunt — {mode === 'ghost' ? 'GhostScan' : 'LiveScan'}</>}
        </button>
      </main>
    </div>
  )
}
