// Privacy sentences that change when sign-in is built in; with it off they stay as they always were.
export function privacyCopy(signIn: boolean) {
  return {
    first: signIn
      ? 'You can use the map without an account. There are no analytics or advertising trackers, and this app sets no cookies.'
      : 'There are no accounts, no cookies and no analytics or advertising trackers.',
    savesNothing: signIn
      ? 'Apart from a sign-in, if you use one, and a short-lived copy of an unsent request that is kept while you sign in, the app saves nothing else in your browser.'
      : 'The app saves nothing else in your browser.',
    account: signIn
      ? "If you sign in, the team's sign-in service (Keycloak) handles your password and sets its own cookies; this app never sees your password. Your browser keeps the sign-in for this tab only (session storage) until you sign out or close the tab. It is sent only to the sign-in service and the Cary Explorer server, which uses it to see who you are and whether you are on the team."
      : null,
    request: signIn
      ? "If you send a request to include a place or business, the Cary Explorer server stores what you typed, with your account's ID if you are signed in. Only the team can see your name and email. They are used to contact you about the request and are erased some time after it is reviewed."
      : null,
    homePoint: signIn
      ? 'Signing in is optional. There are no ads. Places you save stay on your own device.'
      : 'There are no accounts or ads. Places you save stay on your own device.',
  }
}
