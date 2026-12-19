// Tests that the welcome page and credits keep their old wording and links with the request form off, and change only with it on.
import { describe, expect, it } from 'vitest'
import { HOME_FORMS, helpForms, helpIntro, showHelpArea, type FormConfigs } from '../src/features/about/forms'
import { privacyCopy } from '../src/features/about/privacyText'

const FORM = 'https://docs.google.com/forms/d/e/TEST/viewform'
const none: FormConfigs = { feature: { url: '', placeField: '' }, addSpot: { url: '', placeField: '' }, review: { url: '', placeField: '' }, sponsor: { url: '', placeField: '' } }

describe('with the request form off', () => {
  it('keeps the old sentence and every link', () => {
    expect(helpIntro(false, true)).toBe('Know a place we are missing, or run one? Each link opens a short form run by the team. This app does not store what you send.')
    expect(helpForms(HOME_FORMS, false)).toEqual(['addSpot', 'review', 'sponsor'])
    expect(helpForms(['addSpot', 'sponsor'], false)).toEqual(['addSpot', 'sponsor'])
  })
  it('shows the help area only when a form has a link', () => {
    expect(showHelpArea(none)).toBe(false)
    expect(showHelpArea({ ...none, sponsor: { url: FORM, placeField: '' } })).toBe(true)
  })
  it('keeps the privacy text as it was', () => {
    const c = privacyCopy(false)
    expect(c.request).toBeNull()
    expect(c.savesNothing).toBe('The app saves nothing else in your browser.')
  })
})

describe('with the request form on', () => {
  it('hides only "Add a spot"', () => {
    expect(helpForms(HOME_FORMS, true)).toEqual(['review', 'sponsor'])
    expect(helpForms(['addSpot', 'sponsor'], true)).toEqual(['sponsor'])
  })
  it('shows the help area even with no Google links', () => {
    expect(showHelpArea(none, true)).toBe(true)
  })
  it('says the team reviews, and keeps the old "does not store" sentence only for Google links', () => {
    const own = 'Know a place or a local business we are missing? Send it to the team. They review every request before anything appears on the map.'
    expect(helpIntro(true, false)).toBe(own)
    expect(helpIntro(true, true)).toContain(own)
    expect(helpIntro(true, true)).toContain('This app does not store what you send.')
    expect(helpIntro(true, false)).not.toContain('does not store')
  })
  it('adds the request and short-lived copy to the privacy text', () => {
    const c = privacyCopy(true)
    expect(c.request).toContain('Only the team can see your name and email')
    expect(c.savesNothing).toContain('short-lived copy')
    expect(c.savesNothing).toContain('Apart from a sign-in')
  })
})
