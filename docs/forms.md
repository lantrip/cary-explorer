# Team forms

The app shows four links to Google Forms run by the lantrip team. The app collects nothing itself: each link opens the form in a new tab (decision 49). A link stays hidden until its constant holds a valid form link, so the shipped app shows none of them.

When the app is built with sign-in, the in-app Request inclusion form replaces the Add a spot link (decision 56).

All four constants live in `src/features/about/forms.ts`. Anything that is not https on `docs.google.com/forms/` or `forms.gle` is ignored and the link stays hidden.

## Turn one on

1. Create the Google Form and copy its link (Send > link), like `https://docs.google.com/forms/d/e/.../viewform` or a `forms.gle` link.
2. Paste it into the constant for that form (table below).
3. Place forms only, optional, to prefill the place name: in the form's menu choose "Get pre-filled link", type any text in the place question, press "Get link", and copy the `entry.123456` id from the link. Put it in the matching field constant. Use the full `docs.google.com/forms/.../viewform` link for this, since short `forms.gle` links may drop the prefill.

| Form | Link constant | Prefill field constant | Where it shows |
|------|---------------|------------------------|----------------|
| Ask us to feature this place | `FEATURE_FORM_URL` | `FEATURE_FORM_PLACE_FIELD` | Place card |
| Add a spot | `ADD_SPOT_FORM_URL` | none | Welcome page, Credits & privacy |
| Request a review | `REVIEW_FORM_URL` | `REVIEW_FORM_PLACE_FIELD` | Place card (next to the feature link), welcome page |
| Apply to be a sponsor | `SPONSOR_FORM_URL` | none | Welcome page, Credits & privacy |

The welcome page has a "Help build Cary Explorer" area with the Add a spot, Request a review and sponsor links. It does not appear at all while none of the three is set. The Credits & privacy dialog has the same heading for Add a spot and sponsor, also hidden when neither is set. The Privacy text mentions the forms automatically once any link is set.

## Add a spot

The team reads each entry and, if approved, adds the place to the curated-places tab of the content sheet (decision 44). It then appears in the app after the next data refresh. The app stores no personal data.

## Sponsors

Any future sponsored item in the app must carry a clear "Sponsored" label (decision 49).
