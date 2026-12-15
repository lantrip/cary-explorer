import { describe, expect, it } from 'vitest'
import { FEATURE_FORM_PLACE_FIELD, FEATURE_FORM_URL, featureFormLink } from '../src/features/about/featureForm'

const FORM = 'https://docs.google.com/forms/d/e/TEST/viewform'

describe('featureFormLink', () => {
  it('ships unset so the button is hidden', () => {
    expect(FEATURE_FORM_URL).toBe('')
    expect(FEATURE_FORM_PLACE_FIELD).toBe('')
    expect(featureFormLink('Umstead')).toBeNull()
  })

  it('returns null for empty, http, other hosts and junk', () => {
    expect(featureFormLink('A', '')).toBeNull()
    expect(featureFormLink('A', 'not a url')).toBeNull()
    expect(featureFormLink('A', 'http://docs.google.com/forms/d/e/TEST/viewform')).toBeNull()
    expect(featureFormLink('A', 'https://example.com/forms/d/e/TEST/viewform')).toBeNull()
    expect(featureFormLink('A', 'https://docs.google.com/document/d/x')).toBeNull()
    expect(featureFormLink('A', 'https://docs.google.com.evil.com/forms/x')).toBeNull()
    expect(featureFormLink('A', 'http://forms.gle/abc')).toBeNull()
  })

  it('returns the plain link without a prefill field', () => {
    expect(featureFormLink('Umstead', FORM, '')).toBe(FORM)
    expect(featureFormLink('Umstead', 'https://forms.gle/abc', '')).toBe('https://forms.gle/abc')
  })

  it('adds the place name when a field is set', () => {
    expect(featureFormLink('Umstead Park', FORM, 'entry.123')).toBe(`${FORM}?usp=pp_url&entry.123=Umstead+Park`)
  })

  it('encodes &, # and accents', () => {
    const link = new URL(featureFormLink('Cafe & Co #1 Café', FORM, 'entry.9') as string)
    expect(link.searchParams.get('entry.9')).toBe('Cafe & Co #1 Café')
    expect(link.hash).toBe('')
    expect(link.search).toContain('%26')
    expect(link.search).toContain('%23')
  })

  it('keeps an existing query string', () => {
    const link = new URL(featureFormLink('Lake', `${FORM}?hl=en`, 'entry.5') as string)
    expect(link.searchParams.get('hl')).toBe('en')
    expect(link.searchParams.get('usp')).toBe('pp_url')
    expect(link.searchParams.get('entry.5')).toBe('Lake')
    expect(link.search.match(/\?/g)).toHaveLength(1)
  })

  it('ignores a malformed field id', () => {
    expect(featureFormLink('Lake', FORM, 'x&y=1')).toBe(FORM)
  })
})
