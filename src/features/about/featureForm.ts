// Link to the team's "feature this place" Google Form; the button stays hidden until the URL below is set.
// The team pastes the Google Form link here, see docs/feature-form.md.
export const FEATURE_FORM_URL = ''
// Optional prefill field id from the form's "Get pre-filled link", like entry.123456.
export const FEATURE_FORM_PLACE_FIELD = ''

// Why the checks: only ever link to Google Forms over https, and ignore a malformed field id.
export function featureFormLink(
  placeName: string,
  url: string = FEATURE_FORM_URL,
  field: string = FEATURE_FORM_PLACE_FIELD,
): string | null {
  let link: URL
  try {
    link = new URL(url.trim())
  } catch {
    return null
  }
  const isGoogleForm = link.hostname === 'docs.google.com' && link.pathname.startsWith('/forms/')
  if (link.protocol !== 'https:' || !(isGoogleForm || link.hostname === 'forms.gle')) return null
  if (/^entry\.\d+$/.test(field)) {
    // searchParams keeps any existing query and encodes &, # and accents.
    link.searchParams.set('usp', 'pp_url')
    link.searchParams.set(field, placeName)
  }
  return link.toString()
}
