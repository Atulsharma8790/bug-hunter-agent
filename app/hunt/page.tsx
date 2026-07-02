'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { HUNT_STEPS, type ScanMode } from '@/lib/prompts'

type Recon       = { appName: string; inferredStack: string[]; primaryFlows: string[]; criticalAreas: string[]; huntStrategy: string }
type Bug         = { bugId: string; title: string; severity: string; category: string; flow?: string; component?: string; element?: string; area?: string; wcagCriteria?: string; stepsToReproduce?: string[]; expected?: string; actual?: string; issue?: string; impact?: string; recommendation: string }
type BugReport   = { summary: string; totalBugs: number; byCritical: number; byHigh: number; byMedium: number; byLow: number; topBugs: { bugId: string; title: string; severity: string; category: string }[]; overallRisk: string; recommendedActions: string[] }

type StepData = { 1?: Recon; 2?: Bug[]; 3?: Bug[]; 4?: Bug[]; 5?: Bug[]; 6?: BugReport }

const SEV: Record<string, string> = {
  critical: 'bg-red-500/20 text-red-400 border-red-500/40',
  high:     'bg-orange-500/20 text-orange-400 border-orange-500/40',
  medium:   'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  low:      'bg-slate-700 text-slate-400 border-slate-600',
}
const CAT_ICON: Record<string, string> = { ux: '🐛', functional: '⚙️', accessibility: '♿', performance: '🚀' }

export default function HuntPage() {
  const router = useRouter()
  const [activeStep, setActiveStep]    = useState(0)
  const [completedSteps, setCompleted] = useState<number[]>([])
  const [stepData, setStepData]        = useState<StepData>({})
  const [done, setDone]                = useState(false)
  const [error, setError]              = useState('')
  const [pinnedTab, setPinnedTab]      = useState<number | null>(null)
  const [mode, setMode]                = useState<ScanMode>('ghost')
  const [copied, setCopied]            = useState(false)

  const liveBoxRefs   = useRef<Record<number, HTMLPreElement | null>>({})
  const liveTextAccum = useRef<Record<number, string>>({})
  const sseBuffer     = useRef('')
  const abortRef      = useRef<AbortController | null>(null)

  const displayTab = pinnedTab ?? activeStep

  useEffect(() => {
    const input = sessionStorage.getItem('bh_input')
    const m     = sessionStorage.getItem('bh_mode') as ScanMode | null
    if (!input) { router.push('/'); return }
    setMode(m ?? 'ghost')
    startHunt(input, m ?? 'ghost')
    return () => abortRef.current?.abort()
  }, [])

  async function startHunt(input: string, scanMode: ScanMode) {
    abortRef.current = new AbortController()
    try {
      const res = await fetch('/api/hunt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input, mode: scanMode }),
        signal: abortRef.current.signal,
      })

      const reader = res.body!.getReader()
      const dec    = new TextDecoder()

      while (true) {
        const { done: d, value } = await reader.read()
        if (d) break
        sseBuffer.current += dec.decode(value, { stream: true })
        const parts = sseBuffer.current.split('\n\n')
        sseBuffer.current = parts.pop() ?? ''

        for (const part of parts) {
          const line = part.split('\n').find(l => l.startsWith('data: '))
          if (!line) continue
          try {
            const data = JSON.parse(line.slice(6))

            if (data.type === 'step_start') {
              setActiveStep(data.step)
            }

            if (data.type === 'token') {
              const s = data.step ?? 0
              liveTextAccum.current[s] = (liveTextAccum.current[s] ?? '') + data.text
              const el = liveBoxRefs.current[s]
              if (el) { el.textContent += data.text; const c = el.parentElement; if (c) c.scrollTop = c.scrollHeight }
            }

            if (data.type === 'step_result') {
              const s = data.step as keyof StepData
              setStepData(prev => ({ ...prev, [s]: data.data }))
              setCompleted(prev => prev.includes(data.step) ? prev : [...prev, data.step])
            }

            if (data.type === 'complete') {
              setDone(true)
              setActiveStep(0)
              setPinnedTab(prev => prev !== null ? prev : 6)
            }

            if (data.type === 'error') setError(data.message)
          } catch { /**/ }
        }
      }
    } catch (e: unknown) {
      if ((e as Error).name !== 'AbortError') setError((e as Error).message)
    }
  }

  function allBugs(): Bug[] {
    return [
      ...(Array.isArray(stepData[2]) ? stepData[2] : []),
      ...(Array.isArray(stepData[3]) ? stepData[3] : []),
      ...(Array.isArray(stepData[4]) ? stepData[4] : []),
      ...(Array.isArray(stepData[5]) ? stepData[5] : []),
    ].sort((a, b) => {
      const order = { critical: 0, high: 1, medium: 2, low: 3 }
      return (order[a.severity as keyof typeof order] ?? 4) - (order[b.severity as keyof typeof order] ?? 4)
    })
  }

  function exportMarkdown() {
    const bugs = allBugs()
    let md = `# GhostQA Bug Hunt Report\n\n`
    const r = stepData[6] as BugReport | undefined
    if (r) md += `**Total:** ${r.totalBugs} bugs | Critical: ${r.byCritical} | High: ${r.byHigh} | Medium: ${r.byMedium} | Low: ${r.byLow}\n\n`
    bugs.forEach(b => {
      md += `## [${b.severity.toUpperCase()}] ${b.title} (${b.bugId})\n`
      md += `**Category:** ${b.category}\n`
      if (b.stepsToReproduce?.length) md += `**Steps:** ${b.stepsToReproduce.join(' → ')}\n`
      if (b.expected) md += `**Expected:** ${b.expected}\n`
      if (b.actual) md += `**Actual:** ${b.actual}\n`
      md += `**Fix:** ${b.recommendation}\n\n`
    })
    const blob = new Blob([md], { type: 'text/markdown' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ghostqa-report.md'; a.click()
  }

  function copyBugIds() {
    const bugs = allBugs()
    navigator.clipboard.writeText(bugs.map(b => `[${b.severity.toUpperCase()}] ${b.bugId}: ${b.title}`).join('\n'))
    setCopied(true); setTimeout(() => setCopied(false), 2000)
  }

  const report = stepData[6] as BugReport | undefined
  const bugs   = allBugs()

  // ── STEP CONTENT ────────────────────────────────────────────────────────────
  function StepContent({ stepNum }: { stepNum: number }) {
    const isComplete = completedSteps.includes(stepNum)
    const isActive   = activeStep === stepNum

    if (!isComplete && !isActive) {
      return (
        <div className="text-center py-16 text-slate-600">
          <p className="text-4xl mb-3">👻</p>
          <p>Ghost is on its way to this step…</p>
        </div>
      )
    }

    if (isActive && !isComplete) {
      return (
        <div>
          <div className="flex items-center gap-2 mb-4">
            <span className="inline-block w-3 h-3 rounded-full bg-red-500 blink" />
            <span className="text-red-400 font-bold text-sm">Ghost is hunting…</span>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 h-64 overflow-y-auto">
            <pre ref={el => { liveBoxRefs.current[stepNum] = el }}
              className="font-mono text-xs text-slate-300 whitespace-pre-wrap leading-relaxed" />
            <span className="inline-block w-2 h-4 bg-red-500 blink ml-0.5 align-text-bottom" />
          </div>
        </div>
      )
    }

    // Step 1 — Recon
    if (stepNum === 1) {
      const data = stepData[1] as Recon | undefined
      if (!data || Array.isArray(data)) return <RawFallback step={stepNum} />
      return (
        <div className="space-y-4 fade-slide-in">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <p className="text-slate-500 text-xs mb-1">App</p>
            <p className="text-white font-black text-lg">{data.appName}</p>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <p className="text-slate-500 text-xs mb-2 uppercase tracking-widest">Tech Stack</p>
              <div className="flex flex-wrap gap-1">
                {data.inferredStack?.map((s, i) => <span key={i} className="text-xs bg-slate-800 text-slate-300 px-2 py-1 rounded-full">{s}</span>)}
              </div>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <p className="text-slate-500 text-xs mb-2 uppercase tracking-widest">Critical Areas</p>
              <div className="flex flex-wrap gap-1">
                {data.criticalAreas?.map((a, i) => <span key={i} className="text-xs bg-red-500/10 text-red-400 border border-red-500/20 px-2 py-1 rounded-full">{a}</span>)}
              </div>
            </div>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <p className="text-slate-500 text-xs mb-2 uppercase tracking-widest">Primary Flows</p>
            <ol className="space-y-1">
              {data.primaryFlows?.map((f, i) => <li key={i} className="text-slate-300 text-sm flex gap-2"><span className="text-slate-600">{i + 1}.</span>{f}</li>)}
            </ol>
          </div>
          <div className="bg-slate-900 border border-red-500/20 rounded-xl p-4">
            <p className="text-slate-500 text-xs mb-1">Hunt Strategy</p>
            <p className="text-slate-300 text-sm">{data.huntStrategy}</p>
          </div>
        </div>
      )
    }

    // Steps 2–5 — Bug lists
    if (stepNum >= 2 && stepNum <= 5) {
      const data = stepData[stepNum as 2 | 3 | 4 | 5]
      if (!Array.isArray(data)) return <RawFallback step={stepNum} />
      return <BugList bugs={data} />
    }

    // Step 6 — Bug Report
    if (stepNum === 6) {
      const data = stepData[6] as BugReport | undefined
      if (!data || Array.isArray(data)) return <RawFallback step={stepNum} />
      return (
        <div className="space-y-5 fade-slide-in">
          {/* Risk verdict */}
          <div className={`rounded-2xl border p-6 text-center ${SEV[data.overallRisk]}`}>
            <p className="text-4xl mb-2">{data.overallRisk === 'critical' ? '🚨' : data.overallRisk === 'high' ? '⚠️' : data.overallRisk === 'medium' ? '🔶' : '✅'}</p>
            <p className="text-2xl font-black uppercase">{data.overallRisk} Risk</p>
            <p className="text-slate-400 text-sm mt-2">{data.summary}</p>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-4 gap-3">
            {[['Critical', data.byCritical, 'text-red-400'], ['High', data.byHigh, 'text-orange-400'], ['Medium', data.byMedium, 'text-yellow-400'], ['Low', data.byLow, 'text-slate-400']].map(([l, v, c]) => (
              <div key={l as string} className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
                <p className={`text-3xl font-black ${c}`}>{v}</p>
                <p className="text-slate-500 text-xs mt-1">{l}</p>
              </div>
            ))}
          </div>

          {/* Top bugs */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <p className="text-slate-500 text-xs uppercase tracking-widest mb-3">Top Bugs to Fix First</p>
            <div className="space-y-2">
              {data.topBugs?.map((b, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className={`text-xs font-bold px-2 py-0.5 rounded border shrink-0 ${SEV[b.severity]}`}>{b.severity}</span>
                  <span className="text-slate-300 text-sm">{b.title}</span>
                  <span className="ml-auto text-xs text-slate-600">{CAT_ICON[b.category]} {b.category}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Recommended actions */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <p className="text-slate-500 text-xs uppercase tracking-widest mb-3">Recommended Actions</p>
            <ol className="space-y-2">
              {data.recommendedActions?.map((a, i) => (
                <li key={i} className="flex gap-3 text-sm">
                  <span className="text-red-400 font-black shrink-0 w-5">{i + 1}.</span>
                  <span className="text-slate-300">{a}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )
    }

    return null
  }

  function BugList({ bugs }: { bugs: Bug[] }) {
    if (bugs.length === 0) return <p className="text-slate-600 text-center py-8">No bugs found in this category 🎉</p>
    return (
      <div className="space-y-3 fade-slide-in">
        {bugs.map((bug, i) => (
          <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-xs font-bold px-2 py-1 rounded border ${SEV[bug.severity]}`}>{bug.severity}</span>
                <span className="text-white font-bold">{bug.title}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-600 font-mono">{bug.bugId}</span>
                <span className="text-xs bg-slate-800 text-slate-500 px-2 py-0.5 rounded">{CAT_ICON[bug.category]} {bug.category}</span>
              </div>
            </div>

            {(bug.flow || bug.component || bug.element || bug.area) && (
              <p className="text-slate-600 text-xs mb-3 font-mono">{bug.flow ?? bug.component ?? bug.element ?? bug.area}</p>
            )}
            {bug.wcagCriteria && <p className="text-xs text-purple-400 mb-2">WCAG: {bug.wcagCriteria}</p>}

            {bug.stepsToReproduce?.length ? (
              <div className="mb-3">
                <p className="text-slate-500 text-xs mb-1 uppercase tracking-widest">Steps</p>
                <ol className="space-y-0.5">
                  {bug.stepsToReproduce.map((s, j) => <li key={j} className="text-slate-400 text-xs flex gap-2"><span className="text-slate-600">{j+1}.</span>{s}</li>)}
                </ol>
              </div>
            ) : bug.issue ? (
              <p className="text-slate-400 text-sm mb-3">{bug.issue}</p>
            ) : bug.impact ? (
              <p className="text-slate-400 text-sm mb-3">{bug.impact}</p>
            ) : null}

            {(bug.expected || bug.actual) && (
              <div className="grid md:grid-cols-2 gap-2 mb-3">
                {bug.expected && <div className="bg-slate-800 rounded-lg p-2"><p className="text-slate-500 text-xs">Expected</p><p className="text-emerald-400 text-xs">{bug.expected}</p></div>}
                {bug.actual && <div className="bg-slate-800 rounded-lg p-2"><p className="text-slate-500 text-xs">Actual</p><p className="text-red-400 text-xs">{bug.actual}</p></div>}
              </div>
            )}

            <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
              <p className="text-blue-400 text-xs font-bold mb-0.5">Recommendation</p>
              <p className="text-slate-300 text-xs">{bug.recommendation}</p>
            </div>
          </div>
        ))}
      </div>
    )
  }

  function RawFallback({ step }: { step: number }) {
    return (
      <div className="bg-slate-900 rounded-xl p-4 max-h-64 overflow-y-auto">
        <p className="text-slate-500 text-xs mb-2">Raw output</p>
        <pre className="text-slate-300 text-xs font-mono whitespace-pre-wrap">{liveTextAccum.current[step] ?? ''}</pre>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-xl">👻</span>
          <span className="font-black text-white">GhostQA</span>
          <span className="text-slate-500 text-sm">/ {mode === 'ghost' ? 'GhostScan' : 'LiveScan'} / Hunt</span>
        </div>
        <button onClick={() => router.push('/')} className="text-slate-500 hover:text-slate-300 text-xs">← New Hunt</button>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-8">

        {/* Summary bar — after report completes */}
        {report && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 fade-slide-in">
            {[
              { label: 'Total Bugs',    value: report.totalBugs,   color: 'text-white' },
              { label: 'Critical',      value: report.byCritical,  color: 'text-red-400' },
              { label: 'High',          value: report.byHigh,      color: 'text-orange-400' },
              { label: 'Overall Risk',  value: report.overallRisk.toUpperCase(), color: SEV[report.overallRisk]?.split(' ')[1] ?? 'text-white' },
            ].map(s => (
              <div key={s.label} className="bg-slate-900 border border-slate-800 rounded-xl p-4 text-center">
                <p className={`text-2xl font-black ${s.color}`}>{s.value}</p>
                <p className="text-slate-500 text-xs mt-1">{s.label}</p>
              </div>
            ))}
          </div>
        )}

        {error && <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 mb-6 text-red-400">{error}</div>}

        <div className="grid md:grid-cols-[260px_1fr] gap-5">

          {/* Left: step tracker */}
          <div className="space-y-2">
            {HUNT_STEPS.map(step => {
              const isComplete = completedSteps.includes(step.id)
              const isActive   = activeStep === step.id
              const isSelected = displayTab === step.id
              const bugCount   = step.id >= 2 && step.id <= 5 && Array.isArray(stepData[step.id as 2|3|4|5])
                ? (stepData[step.id as 2|3|4|5] as Bug[]).length : null

              return (
                <button key={step.id} onClick={() => setPinnedTab(step.id)}
                  className={`w-full text-left rounded-xl border p-4 transition-all ${
                    isSelected ? 'border-red-500/60 bg-red-500/10' :
                    isComplete ? 'border-emerald-500/30 bg-emerald-500/5 hover:border-emerald-500/50 cursor-pointer' :
                    isActive   ? 'border-red-500/40 bg-red-500/5 pulse-ring cursor-default' :
                                 'border-slate-800 bg-slate-900/50 opacity-40 cursor-default'
                  }`}>
                  <div className="flex items-center gap-3 mb-1">
                    <span className={`text-lg ${isActive && !isComplete ? 'spin-slow inline-block' : ''}`}>{step.icon}</span>
                    <span className="text-sm font-bold text-white">{step.label}</span>
                    <span className="ml-auto text-xs flex items-center gap-1">
                      {bugCount !== null && <span className="text-red-400 font-bold">{bugCount}</span>}
                      {isComplete ? <span className="text-emerald-400">✓</span> :
                       isActive   ? <span className="text-red-400 blink">●</span> :
                                    <span className="text-slate-700">–</span>}
                    </span>
                  </div>
                  <p className="text-slate-600 text-xs leading-tight">{step.description}</p>
                </button>
              )
            })}

            {/* All bugs view */}
            {done && bugs.length > 0 && (
              <button onClick={() => setPinnedTab(-1)}
                className={`w-full text-left rounded-xl border p-4 transition-all ${displayTab === -1 ? 'border-red-500/60 bg-red-500/10' : 'border-red-500/20 bg-red-500/5 hover:border-red-500/40'}`}>
                <div className="flex items-center gap-2">
                  <span>🗂️</span>
                  <span className="text-sm font-bold text-white">All Bugs</span>
                  <span className="ml-auto text-red-400 font-black text-sm">{bugs.length}</span>
                </div>
                <p className="text-slate-600 text-xs mt-1">Severity-sorted full list</p>
              </button>
            )}

            {done && (
              <div className="mt-2 space-y-2">
                <button onClick={copyBugIds} className="w-full text-sm bg-slate-800 border border-slate-700 text-slate-300 hover:text-white py-2.5 rounded-xl transition-colors">
                  {copied ? '✓ Copied!' : '📋 Copy Bug IDs'}
                </button>
                <button onClick={exportMarkdown} className="w-full text-sm bg-red-500/20 border border-red-500/40 text-red-400 hover:text-red-300 py-2.5 rounded-xl transition-colors">
                  ↓ Export Report
                </button>
              </div>
            )}
          </div>

          {/* Right: content panel */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 min-h-80">
            {displayTab === -1 ? (
              // All bugs view
              <div>
                <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-800">
                  <span className="text-xl">🗂️</span>
                  <div><h2 className="font-bold text-white">All Bugs — Severity Sorted</h2><p className="text-slate-500 text-xs">{bugs.length} bugs found across all categories</p></div>
                </div>
                <BugList bugs={bugs} />
              </div>
            ) : displayTab === 0 ? (
              <div className="text-center py-16">
                <div className="inline-block w-10 h-10 border-4 border-red-500/30 border-t-red-500 rounded-full spin-slow mb-4" />
                <p className="text-slate-400">Deploying ghost…</p>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-800">
                  <span className="text-xl">{HUNT_STEPS[displayTab - 1]?.icon}</span>
                  <div>
                    <h2 className="font-bold text-white">Step {displayTab} — {HUNT_STEPS[displayTab - 1]?.label}</h2>
                    <p className="text-slate-500 text-xs">{HUNT_STEPS[displayTab - 1]?.description}</p>
                  </div>
                  {completedSteps.includes(displayTab) && activeStep !== displayTab && <span className="ml-auto text-emerald-400 text-sm font-bold">✓</span>}
                  {activeStep === displayTab && !completedSteps.includes(displayTab) && <span className="ml-auto text-red-400 text-sm font-bold blink">● Hunting</span>}
                </div>
                <StepContent stepNum={displayTab} />
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
