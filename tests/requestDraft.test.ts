// Tests for keeping the unsent form across the sign-in redirect, including stored data that is broken or hostile.
import { describe, expect, it } from 'vitest'
import { parseDraft, saveDraft, takeDraft } from '../src/features/request/draft'
import { EMPTY_DRAFT, LIMITS, type Draft } from '../src/features/request/form'

const full: Draft = { kind: 'business', title: 'Fake Cafe', category: 'Shop', address: '1 Fake St', website: 'https://example.test', description: 'd', reason: 'r', contactName: 'Fay', contactEmail: 'a@example.test', point: [-78.78, 35.79] }
const fakeStore = (initial: Record<string, string> = {}) => {
  const data = { ...initial }
  return {
    data,
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
    removeItem: (k: string) => void delete data[k],
  }
}

describe('parseDraft', () => {
  it('restores what was saved', () => {
    expect(parseDraft(JSON.stringify(full))).toEqual(full)
  })
  it('returns null for nothing, junk, arrays and non-objects', () => {
    for (const raw of [null, '', 'not json', '[]', 'null', '5', '"x"', '{"a":']) expect(parseDraft(raw), String(raw)).toBeNull()
  })
  it('returns null for oversized data', () => {
    expect(parseDraft(JSON.stringify({ title: 'x'.repeat(20_000) }))).toBeNull()
  })
  it('keeps only known string fields, cut to their limits', () => {
    const hostile = JSON.stringify({ ...full, title: 'x'.repeat(LIMITS.title + 50), description: 7, reason: ['x'], isAdmin: true }).replace('{', '{"__proto__":{"polluted":1},')
    const d = parseDraft(hostile)
    expect(d?.title).toHaveLength(LIMITS.title)
    expect(d?.description).toBe('')
    expect(d?.reason).toBe('')
    expect(d).not.toHaveProperty('isAdmin')
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
  it('falls back for an unknown kind, a category that does not fit and a bad point', () => {
    expect(parseDraft(JSON.stringify({ ...full, kind: 'admin' }))?.kind).toBe('place')
    expect(parseDraft(JSON.stringify({ ...full, kind: 'place', category: 'Shop' }))?.category).toBe('')
    for (const point of [[1, 2], [-78.7], ['a', 'b'], [-78.7, 35.8, 1], 'x', null, { 0: -78.7, 1: 35.8 }, [null, null]]) {
      expect(parseDraft(JSON.stringify({ ...full, point }))?.point, JSON.stringify(point)).toBeNull()
    }
  })
  it('fills in everything missing', () => {
    expect(parseDraft('{}')).toEqual(EMPTY_DRAFT)
  })
})

describe('saveDraft and takeDraft', () => {
  it('round trips and deletes the stored copy at once, even when it is unreadable', () => {
    const s = fakeStore()
    saveDraft(s, 'k', full)
    expect(takeDraft(s, 'k')).toEqual(full)
    expect(s.data).toEqual({})
    const bad = fakeStore({ k: 'garbage' })
    expect(takeDraft(bad, 'k')).toBeNull()
    expect(bad.data).toEqual({})
  })
  it('survives a store that throws', () => {
    const boom = () => {
      throw new Error('blocked')
    }
    const s = { getItem: boom, setItem: boom, removeItem: boom }
    expect(() => saveDraft(s, 'k', full)).not.toThrow()
    expect(takeDraft(s, 'k')).toBeNull()
  })
})
