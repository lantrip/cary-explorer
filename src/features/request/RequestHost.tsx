// Loads the request dialog the first time it is opened. If the file cannot load, a small box says so and offers a reload.
import { Suspense, lazy, type ComponentType } from 'react'
import { ACTION_BUTTON } from '../../lib/styles'
import { closeRequest, useRequestStore } from './requestStore'

function LoadFailed() {
  return (
    <div role="alert" className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md space-y-2 rounded-card border border-line bg-white p-3 text-sm text-ink shadow-lg">
      <p>The form could not be loaded. Check your connection and try again.</p>
      <div className="flex gap-2">
        <button type="button" className={ACTION_BUTTON} onClick={() => window.location.reload()}>
          Reload the page
        </button>
        <button
          type="button"
          className={ACTION_BUTTON}
          onClick={() => {
            closeRequest()
            Dialog = make()
          }}
        >
          Close
        </button>
      </div>
    </div>
  )
}
// React.lazy keeps a failure for good, so closing the box makes a fresh one.
const make = () => lazy<ComponentType>(() => import('./RequestDialog').catch(() => ({ default: LoadFailed })))
let Dialog = make()

export function RequestHost() {
  const open = useRequestStore((s) => s.open)
  return open ? (
    <Suspense fallback={null}>
      <Dialog />
    </Suspense>
  ) : null
}
