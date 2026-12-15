# "Ask us to feature this place" form

The place card shows an "Ask us to feature this place" link only when a Google Form link is set. The app collects nothing itself: the link opens the form in a new tab.

## Turn it on

1. Create the Google Form and copy its link (Send > link), like `https://docs.google.com/forms/d/e/.../viewform` or a `forms.gle` link.
2. Paste it into `FEATURE_FORM_URL` in `src/features/about/featureForm.ts`. Anything that is not https on `docs.google.com/forms/` or `forms.gle` is ignored and the link stays hidden.
3. Optional, to prefill the place name: in the form's menu choose "Get pre-filled link", type any text in the place question, press "Get link", and copy the `entry.123456` id from the link. Put it in `FEATURE_FORM_PLACE_FIELD`. Use the full `docs.google.com/forms/.../viewform` link for this, since short `forms.gle` links may drop the prefill.

The Privacy text in Credits & privacy mentions the form automatically once the link is set.
