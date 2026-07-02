import { NextResponse } from 'next/server'
import { parse } from 'node-html-parser'

export const runtime = 'nodejs'
export const maxDuration = 30

export async function POST(req: Request) {
  try {
    const { url } = await req.json()
    if (!url) return NextResponse.json({ error: 'URL is required' }, { status: 400 })

    // Normalise URL
    const target = url.startsWith('http') ? url : `https://${url}`

    const res = await fetch(target, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; GhostQA/1.0; bug-hunter-agent)',
        Accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
    })

    if (!res.ok) return NextResponse.json({ error: `Failed to fetch page: HTTP ${res.status}` }, { status: res.status })

    const html = await res.text()
    const root = parse(html)

    // Extract meaningful content for AI analysis
    const title   = root.querySelector('title')?.text ?? ''
    const metas   = root.querySelectorAll('meta').map(m => `${m.getAttribute('name') ?? m.getAttribute('property') ?? ''}: ${m.getAttribute('content') ?? ''}`)
    const h1s     = root.querySelectorAll('h1').map(h => h.text.trim()).filter(Boolean)
    const h2s     = root.querySelectorAll('h2').map(h => h.text.trim()).filter(Boolean).slice(0, 10)
    const links   = root.querySelectorAll('a').map(a => ({ text: a.text.trim(), href: a.getAttribute('href') ?? '' })).filter(l => l.text).slice(0, 30)
    const buttons = root.querySelectorAll('button, input[type=submit], input[type=button]').map(b => b.text.trim() || b.getAttribute('value') || b.getAttribute('type')).filter(Boolean)
    const inputs  = root.querySelectorAll('input, textarea, select').map(i => ({ type: i.getAttribute('type') ?? i.tagName, name: i.getAttribute('name') ?? '', placeholder: i.getAttribute('placeholder') ?? '', required: i.getAttribute('required') !== null, label: i.getAttribute('aria-label') ?? '' }))
    const imgs    = root.querySelectorAll('img')
    const imgsNoAlt = imgs.filter(i => !i.getAttribute('alt')).length
    const forms   = root.querySelectorAll('form').length
    const scripts = root.querySelectorAll('script[src]').map(s => s.getAttribute('src') ?? '').filter(Boolean).slice(0, 15)
    const styles  = root.querySelectorAll('link[rel=stylesheet]').map(l => l.getAttribute('href') ?? '').filter(Boolean)

    // Accessibility quick checks
    const missingLangAttr = !root.querySelector('html')?.getAttribute('lang')
    const missingMainLandmark = !root.querySelector('main, [role=main]')
    const headingCount = { h1: h1s.length, h2: h2s.length, h3: root.querySelectorAll('h3').length }
    const iframesNoTitle = root.querySelectorAll('iframe').filter(i => !i.getAttribute('title')).length

    const summary = [
      `URL: ${target}`,
      `Page title: ${title}`,
      `Meta description: ${metas.find(m => m.startsWith('description:')) ?? 'missing'}`,
      `H1 headings: ${h1s.join(' | ') || 'NONE'}`,
      `H2 headings (first 10): ${h2s.join(' | ') || 'none'}`,
      `Heading hierarchy: h1=${headingCount.h1}, h2=${headingCount.h2}, h3=${headingCount.h3}`,
      `Forms found: ${forms}`,
      `Input fields: ${JSON.stringify(inputs.slice(0, 20))}`,
      `Buttons/CTAs: ${buttons.join(', ') || 'none'}`,
      `Links (first 30): ${links.map(l => `"${l.text}" → ${l.href}`).join('; ')}`,
      `Images total: ${imgs.length} | Missing alt text: ${imgsNoAlt}`,
      `iframes without title: ${iframesNoTitle}`,
      `External scripts: ${scripts.join(', ') || 'none'}`,
      `Stylesheets: ${styles.length}`,
      `html[lang] missing: ${missingLangAttr}`,
      `<main> landmark missing: ${missingMainLandmark}`,
      `Metas: ${metas.slice(0, 8).join(' | ')}`,
    ].join('\n')

    return NextResponse.json({
      content: summary,
      meta: { url: target, title, forms, inputs: inputs.length, imgs: imgs.length, imgsNoAlt },
    })
  } catch (e: unknown) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
