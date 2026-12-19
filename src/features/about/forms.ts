// The lantrip team's Google Forms (feature, add a spot, review, sponsor): link constants and one validated link builder.
// The team pastes each Google Form link below, see docs/forms.md. A form stays hidden until its link is valid.
export const FEATURE_FORM_URL = ''
// Optional prefill field ids from the form's "Get pre-filled link", like entry.123456.
export const FEATURE_FORM_PLACE_FIELD = ''
export const ADD_SPOT_FORM_URL = ''
export const REVIEW_FORM_URL = ''
export const REVIEW_FORM_PLACE_FIELD = ''
export const SPONSOR_FORM_URL = ''

export type FormId = 'feature' | 'addSpot' | 'review' | 'sponsor'

export interface FormConfig {
  url: string
  /** Prefill field id for the place name; only the two place forms use it. */
  placeField: string
}

export type FormConfigs = Record<FormId, FormConfig>

export const FORMS: FormConfigs = {
  feature: { url: FEATURE_FORM_URL, placeField: FEATURE_FORM_PLACE_FIELD },
  addSpot: { url: ADD_SPOT_FORM_URL, placeField: '' },
  review: { url: REVIEW_FORM_URL, placeField: REVIEW_FORM_PLACE_FIELD },
  sponsor: { url: SPONSOR_FORM_URL, placeField: '' },
}

/** Plain-language link text for each form. */
export const FORM_LABELS: Record<FormId, string> = {
  feature: 'Ask us to feature this place',
  addSpot: 'Add a spot',
  review: 'Request a review',
  sponsor: 'Apply to be a sponsor',
}

// Why the checks: only ever link to Google Forms over https, and ignore a malformed field id.
export function buildFormLink(url: string, placeName = '', field = ''): string | null {
  let link: URL
  try {
    link = new URL(url.trim())
  } catch {
    return null
  }
  const isGoogleForm = link.hostname === 'docs.google.com' && link.pathname.startsWith('/forms/')
  if (link.protocol !== 'https:' || !(isGoogleForm || link.hostname === 'forms.gle')) return null
  if (placeName && /^entry\.\d+$/.test(field)) {
    // searchParams keeps any existing query and encodes &, # and accents.
    link.searchParams.set('usp', 'pp_url')
    link.searchParams.set(field, placeName)
  }
  return link.toString()
}

/** The link for one form, or null (hidden) when its constant is empty or not a valid Google Form link. */
export function formLink(id: FormId, placeName = '', forms: FormConfigs = FORMS): string | null {
  return buildFormLink(forms[id].url, placeName, forms[id].placeField)
}

/** The forms that have a valid link, in the order given. */
export function visibleForms(ids: FormId[], forms: FormConfigs = FORMS): FormId[] {
  return ids.filter((id) => formLink(id, '', forms) !== null)
}

/** The forms the welcome page offers. Not the feature form: that one is per place. */
export const HOME_FORMS: FormId[] = ['addSpot', 'review', 'sponsor']

/** The in-app request form does the job of "Add a spot", so that link goes while the form exists. */
export function helpForms(ids: FormId[], requestOn: boolean): FormId[] {
  return requestOn ? ids.filter((id) => id !== 'addSpot') : ids
}

/** The welcome page shows its "Help build Cary Explorer" area when the request form exists or at least one form has a link. */
export function showHelpArea(forms: FormConfigs = FORMS, requestOn = false): boolean {
  return requestOn || visibleForms(HOME_FORMS, forms).length > 0
}

const GOOGLE_NOTE = 'Each link opens a short form run by the team. This app does not store what you send.'

/** The sentence under "Help build Cary Explorer". With the request form, "does not store" is only true for the Google links. */
export function helpIntro(requestOn: boolean, googleLinksShown: boolean): string {
  if (!requestOn) return `Know a place we are missing, or run one? ${GOOGLE_NOTE}`
  const own = 'Know a place or a local business we are missing? Send it to the team. They review every request before anything appears on the map.'
  return googleLinksShown ? `${own} ${GOOGLE_NOTE}` : own
}
