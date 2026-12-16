// Tests for the team form links: shipped state, the validated builder, prefill and the welcome-page area.
import { describe, expect, it } from 'vitest'
import {
  FORMS,
  HOME_FORMS,
  buildFormLink,
  formLink,
  showHelpArea,
  visibleForms,
  type FormConfigs,
  type FormId,
} from '../src/features/about/forms'

const FORM = 'https://docs.google.com/forms/d/e/TEST/viewform'
const IDS: FormId[] = ['feature', 'addSpot', 'review', 'sponsor']
const empty: FormConfigs = {
  feature: { url: '', placeField: '' },
  addSpot: { url: '', placeField: '' },
  review: { url: '', placeField: '' },
  sponsor: { url: '', placeField: '' },
}
const only = (id: FormId, url = FORM, placeField = ''): FormConfigs => ({ ...empty, [id]: { url, placeField } })

describe('shipped state', () => {
  it('ships every form unset so all links are hidden', () => {
    for (const id of IDS) {
      expect(FORMS[id].url).toBe('')
      expect(FORMS[id].placeField).toBe('')
      expect(formLink(id, 'Umstead')).toBeNull()
    }
  })
})

describe('buildFormLink', () => {
  it('returns null for empty, http, other hosts and junk', () => {
    expect(buildFormLink('', 'A')).toBeNull()
    expect(buildFormLink('not a url', 'A')).toBeNull()
    expect(buildFormLink('http://docs.google.com/forms/d/e/TEST/viewform', 'A')).toBeNull()
    expect(buildFormLink('https://example.com/forms/d/e/TEST/viewform', 'A')).toBeNull()
    expect(buildFormLink('https://docs.google.com/document/d/x', 'A')).toBeNull()
    expect(buildFormLink('https://docs.google.com.evil.com/forms/x', 'A')).toBeNull()
    expect(buildFormLink('http://forms.gle/abc', 'A')).toBeNull()
  })

  it('returns the plain link without a prefill field', () => {
    expect(buildFormLink(FORM, 'Umstead', '')).toBe(FORM)
    expect(buildFormLink('https://forms.gle/abc', 'Umstead', '')).toBe('https://forms.gle/abc')
    expect(buildFormLink(FORM)).toBe(FORM)
  })

  it('adds the place name when a field is set', () => {
    expect(buildFormLink(FORM, 'Umstead Park', 'entry.123')).toBe(`${FORM}?usp=pp_url&entry.123=Umstead+Park`)
  })

  it('does not prefill an empty place name', () => {
    expect(buildFormLink(FORM, '', 'entry.123')).toBe(FORM)
  })

  it('encodes &, # and accents', () => {
    const link = new URL(buildFormLink(FORM, 'Cafe & Co #1 Café', 'entry.9') as string)
    expect(link.searchParams.get('entry.9')).toBe('Cafe & Co #1 Café')
    expect(link.hash).toBe('')
    expect(link.search).toContain('%26')
    expect(link.search).toContain('%23')
  })

  it('keeps an existing query string', () => {
    const link = new URL(buildFormLink(`${FORM}?hl=en`, 'Lake', 'entry.5') as string)
    expect(link.searchParams.get('hl')).toBe('en')
    expect(link.searchParams.get('usp')).toBe('pp_url')
    expect(link.searchParams.get('entry.5')).toBe('Lake')
    expect(link.search.match(/\?/g)).toHaveLength(1)
  })

  it('ignores a malformed field id', () => {
    expect(buildFormLink(FORM, 'Lake', 'x&y=1')).toBe(FORM)
  })
})

describe('formLink for each form', () => {
  it.each(IDS)('%s is hidden when empty or invalid and shown when valid', (id) => {
    expect(formLink(id, 'A', empty)).toBeNull()
    expect(formLink(id, 'A', only(id, 'https://example.com/forms/x'))).toBeNull()
    expect(formLink(id, 'A', only(id))).toBe(FORM)
  })

  it('prefills the place name for the two place forms', () => {
    for (const id of ['feature', 'review'] as const) {
      expect(formLink(id, 'Umstead Park', only(id, FORM, 'entry.1111'))).toBe(`${FORM}?usp=pp_url&entry.1111=Umstead+Park`)
    }
  })

  it('one form having a link does not show the others', () => {
    const forms = only('review')
    expect(formLink('feature', 'A', forms)).toBeNull()
    expect(visibleForms(IDS, forms)).toEqual(['review'])
  })
})

describe('welcome-page help area', () => {
  it('is hidden when no link is set', () => {
    expect(showHelpArea()).toBe(false)
    expect(showHelpArea(empty)).toBe(false)
  })

  it('is hidden when only the feature form or an invalid link is set', () => {
    expect(showHelpArea(only('feature'))).toBe(false)
    expect(showHelpArea(only('addSpot', 'http://forms.gle/abc'))).toBe(false)
  })

  it('shows when any of its three forms has a valid link', () => {
    for (const id of HOME_FORMS) expect(showHelpArea(only(id))).toBe(true)
  })
})
