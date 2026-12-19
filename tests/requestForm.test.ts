// Tests for the request form's pure rules: validation, limits, website cleanup, payload and the sign-in setting.
import { describe, expect, it } from 'vitest'
import { CATEGORIES, EMPTY_DRAFT, LIMITS, MSG_OUTSIDE, buildPayload, inCoverage, normaliseWebsite, parseNeedsSignIn, validate, type Draft } from '../src/features/request/form'

const ok: Draft = { ...EMPTY_DRAFT, title: ' Fake Test Park ', description: ' A fake place. ', contactEmail: ' a@example.test ', address: ' 1 Fake St ' }

describe('validate', () => {
  it('accepts the smallest good request, with an address or a point', () => {
    expect(validate(ok)).toEqual({})
    expect(validate({ ...ok, address: '', point: [-78.78, 35.79] })).toEqual({})
  })
  it('asks for the required fields in plain words', () => {
    const e = validate(EMPTY_DRAFT)
    expect(Object.keys(e).sort()).toEqual(['address', 'contactEmail', 'description', 'title'])
    expect(e.address).toContain('address')
  })
  it('treats spaces only as empty', () => {
    expect(validate({ ...ok, title: '   ' }).title).toBeDefined()
    expect(validate({ ...ok, address: '  ' }).address).toBeDefined()
  })
  it.each([
    ['title', LIMITS.title],
    ['address', LIMITS.address],
    ['description', LIMITS.description],
    ['reason', LIMITS.reason],
    ['contactName', LIMITS.contactName],
  ] as const)('allows %s at its limit and rejects one more', (field, max) => {
    expect(validate({ ...ok, [field]: 'x'.repeat(max) })[field]).toBeUndefined()
    expect(validate({ ...ok, [field]: 'x'.repeat(max + 1) })[field]).toContain(String(max))
  })
  it('checks the email shape and length', () => {
    for (const m of ['nope', 'a@b', 'a b@c.test', `${'x'.repeat(250)}@c.test`]) expect(validate({ ...ok, contactEmail: m }).contactEmail, m).toBeDefined()
  })
  it('accepts an https website, a bare domain, or none; rejects others', () => {
    for (const w of ['', 'https://example.test/a?b=1', 'example.test', ' example.test/x ']) expect(validate({ ...ok, website: w }).website, w).toBeUndefined()
    for (const w of ['http://example.test', 'ftp://example.test', 'javascript:alert(1)', 'https://u:p@example.test', 'not a site', 'https://localhost']) {
      expect(validate({ ...ok, website: w }).website, w).toBeDefined()
    }
  })
  it('keeps the category to the list for the kind', () => {
    expect(validate({ ...ok, category: 'Shop', kind: 'business' }).category).toBeUndefined()
    expect(validate({ ...ok, category: 'Shop', kind: 'place' }).category).toBeDefined()
    expect(CATEGORIES.place).toContain('Other')
  })
  it('rejects a point outside the area, even from a restored draft', () => {
    expect(validate({ ...ok, point: [-80, 35.79] }).point).toBe(MSG_OUTSIDE)
  })
})

describe('inCoverage', () => {
  it('is inclusive at the edges and rejects junk', () => {
    expect(inCoverage([-79.1, 35.4])).toBe(true)
    expect(inCoverage([-78.1, 36.2])).toBe(true)
    expect(inCoverage([-79.11, 35.8])).toBe(false)
    expect(inCoverage([-78.5, 36.21])).toBe(false)
    expect(inCoverage([NaN, 35.8])).toBe(false)
    expect(inCoverage([-78.5, Infinity])).toBe(false)
  })
})

describe('normaliseWebsite', () => {
  it('adds https:// to a bare domain only', () => {
    expect(normaliseWebsite('example.test')).toBe('https://example.test')
    expect(normaliseWebsite(' www.example.test/a ')).toBe('https://www.example.test/a')
    expect(normaliseWebsite('https://example.test')).toBe('https://example.test')
    expect(normaliseWebsite('http://example.test')).toBe('http://example.test')
    expect(normaliseWebsite('')).toBe('')
    expect(normaliseWebsite('hello')).toBe('hello')
  })
})

describe('buildPayload', () => {
  it('sends trimmed required values and leaves empty optional ones out', () => {
    expect(buildPayload(ok)).toEqual({ kind: 'place', title: 'Fake Test Park', description: 'A fake place.', contactEmail: 'a@example.test', address: '1 Fake St' })
  })
  it('includes the optional fields, the point and the website fix when given', () => {
    const p = buildPayload({ ...ok, kind: 'business', category: 'Shop', website: 'example.test', reason: ' why ', contactName: ' Fay ', point: [-78.78, 35.79] })
    expect(p).toMatchObject({ kind: 'business', category: 'Shop', website: 'https://example.test', reason: 'why', contactName: 'Fay', lon: -78.78, lat: 35.79 })
  })
  it('sends the honeypot only when something is in it', () => {
    expect(buildPayload(ok)).not.toHaveProperty('company_fax')
    expect(buildPayload(ok, 'x')).toHaveProperty('company_fax', 'x')
  })
})

describe('parseNeedsSignIn', () => {
  it('is true unless the value is exactly "false"', () => {
    expect(parseNeedsSignIn(undefined)).toBe(true)
    for (const v of ['', 'true', 'False', 'FALSE', ' false', 'false ', '0', 'no']) expect(parseNeedsSignIn(v), v).toBe(true)
    expect(parseNeedsSignIn('false')).toBe(false)
  })
})
