import { describe, expect, it } from 'vitest'
import { MSG_CANCELLED, MSG_FAILED, runCallback } from '../src/features/auth/callback'

function run(href: string, exchange: (h: string) => Promise<unknown>, saved: string | null = null) {
  const log: string[] = []
  const p = runCallback({
    href,
    replace: (u) => log.push(`replace ${u}`),
    exchange: (h) => {
      log.push('exchange')
      return exchange(h)
    },
    takeReturn: () => saved,
  })
  return { log, p }
}

describe('runCallback', () => {
  it('cleans the address before the exchange starts, then returns to the saved page', async () => {
    const href = 'https://cary.test/auth/callback?code=abc&state=xyz'
    let seen = ''
    const { log, p } = run(href, async (h) => ((seen = h), {}), '/map?place=p1')
    expect(log).toEqual(['replace /auth/callback', 'exchange'])
    const r = await p
    expect(seen).toBe(href)
    expect(r).toMatchObject({ path: '/map?place=p1', message: null })
    expect(log.at(-1)).toBe('replace /map?place=p1')
  })
  it('refuses an unsafe saved page', async () => {
    const { p } = run('https://cary.test/auth/callback?code=a&state=b', async () => ({}), '//evil.test')
    expect((await p).path).toBe('/')
  })
  it('says cancelled for access_denied', async () => {
    const { p, log } = run('https://cary.test/auth/callback?error=access_denied&state=b', async () => Promise.reject(new Error('boom')), '/map?x=1')
    expect(await p).toMatchObject({ path: '/map?x=1', message: MSG_CANCELLED, result: null })
    expect(log.at(-1)).toBe('replace /map?x=1')
  })
  it('shows a plain message for any other failure, never the raw error', async () => {
    const { p } = run('https://cary.test/auth/callback?error=server_error&error_description=<script>', async () => Promise.reject(new Error('<script>')))
    expect((await p).message).toBe(MSG_FAILED)
  })
  it('falls back to / when nothing was saved (storage blocked)', async () => {
    const { p } = run('https://cary.test/auth/callback?code=a&state=b', async () => ({}))
    expect((await p).path).toBe('/')
  })
  it('handles the callback opened directly or reloaded', async () => {
    const { p } = run('https://cary.test/auth/callback', async () => Promise.reject(new Error('No state in response')))
    expect(await p).toMatchObject({ path: '/', message: MSG_FAILED })
  })
})
