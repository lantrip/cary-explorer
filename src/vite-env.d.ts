// Types for Vite's import.meta.env, including the public sign-in settings.
/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_OIDC_AUTHORITY?: string
  readonly VITE_OIDC_CLIENT_ID?: string
  readonly VITE_SIGN_OUT_PATH?: string
  readonly VITE_SUBMIT_NEEDS_SIGN_IN?: string
}
