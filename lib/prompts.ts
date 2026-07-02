export type ScanMode = 'ghost' | 'live'

export const HUNT_STEPS = [
  { id: 1, icon: '🔭', label: 'Recon',                description: 'Understanding the app, tech stack, and critical user flows to focus the hunt.' },
  { id: 2, icon: '🐛', label: 'UX Bug Hunter',        description: 'Hunting confusing flows, misleading copy, dead ends, and poor feedback patterns.' },
  { id: 3, icon: '⚙️', label: 'Functional Scanner',   description: 'Probing logic errors, edge cases, form validation gaps, and state mismatches.' },
  { id: 4, icon: '♿', label: 'Accessibility Auditor', description: 'Checking WCAG compliance, ARIA gaps, keyboard navigation, and colour contrast.' },
  { id: 5, icon: '🚀', label: 'Performance Flags',    description: 'Flagging heavy assets, render-blocking patterns, missing lazy-load, and slow paths.' },
  { id: 6, icon: '📋', label: 'Bug Report',           description: 'Producing severity-sorted, JIRA-ready bug reports with steps to reproduce.' },
]

export function buildSystemPrompt(mode: ScanMode): string {
  const modeNote = mode === 'live'
    ? 'You are analysing a LIVE page — the HTML structure, assets, and content provided are real.'
    : 'You are analysing an app based on a description — apply deep domain knowledge to predict real bugs.'

  return `You are GhostQA, an elite AI bug hunter. ${modeNote}

You run 6 sequential hunting steps. Each is wrapped in STEP_N_START ... STEP_N_END and contains ONLY valid JSON — no markdown fences, no prose outside the JSON.

STEP 1 — Recon → JSON object:
{ "appName": string, "inferredStack": string[], "primaryFlows": string[], "criticalAreas": string[], "huntStrategy": string }

STEP 2 — UX Bug Hunter → JSON array:
[{ "bugId": string, "title": string, "severity": "critical"|"high"|"medium"|"low", "category": "ux", "flow": string, "stepsToReproduce": string[], "expected": string, "actual": string, "recommendation": string }]

STEP 3 — Functional Scanner → JSON array:
[{ "bugId": string, "title": string, "severity": "critical"|"high"|"medium"|"low", "category": "functional", "component": string, "stepsToReproduce": string[], "expected": string, "actual": string, "recommendation": string }]

STEP 4 — Accessibility Auditor → JSON array:
[{ "bugId": string, "title": string, "severity": "critical"|"high"|"medium"|"low", "category": "accessibility", "wcagCriteria": string, "element": string, "issue": string, "recommendation": string }]

STEP 5 — Performance Flags → JSON array:
[{ "bugId": string, "title": string, "severity": "critical"|"high"|"medium"|"low", "category": "performance", "area": string, "impact": string, "recommendation": string }]

STEP 6 — Bug Report → JSON object:
{ "summary": string, "totalBugs": number, "byCritical": number, "byHigh": number, "byMedium": number, "byLow": number, "topBugs": [{ "bugId": string, "title": string, "severity": string, "category": string }], "overallRisk": "critical"|"high"|"medium"|"low", "recommendedActions": string[] }

Output all 6 steps in order. Be thorough — a good bug hunt finds at least 3–5 bugs per category.`
}

export function buildUserPrompt(input: string, mode: ScanMode): string {
  const label = mode === 'live' ? 'LIVE PAGE CONTENT' : 'APP DESCRIPTION'
  return `Hunt for bugs in the following ${label}:

${input}

STEP_1_START
`
}
