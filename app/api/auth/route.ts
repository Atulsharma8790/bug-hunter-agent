import { NextResponse } from 'next/server'
export async function POST(req: Request) {
  const { passcode } = await req.json()
  return passcode === process.env.ACCESS_PASSCODE
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: 'Invalid passcode' }, { status: 401 })
}
