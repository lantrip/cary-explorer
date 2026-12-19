// Top-level layout: full-screen map with the place panel (side panel on desktop, bottom sheet on mobile), under the welcome page on a plain visit.
import { MapView } from '../features/map/MapView'
import { useUrlSync } from './useUrlSync'
import { PlacePanel } from '../features/places/PlacePanel'
import { AboutDialog } from '../features/about/AboutDialog'
import { AuthMessage } from '../features/auth/AccountControl'
import { RequestHost } from '../features/request/RequestHost'
import { useRequestStore } from '../features/request/requestStore'
import { HomePage } from '../features/home/HomePage'
import { useAppStore } from '../store/useAppStore'

export default function App() {
  useUrlSync()
  const homeOpen = useAppStore((s) => s.homeOpen)
  const aboutOpen = useAppStore((s) => s.aboutOpen)
  const requestOpen = useRequestStore((s) => s.open)
  return (
    <>
      {/* While home is open the map keeps loading but is inert: no focus, no clicks, and out of the accessibility tree. */}
      <main className="relative h-dvh w-screen overflow-hidden" inert={homeOpen} aria-hidden={homeOpen || undefined}>
        <MapView />
        <PlacePanel />
      </main>
      {homeOpen && <HomePage />}
      <AboutDialog />
      <RequestHost />
      {!aboutOpen && !requestOpen && <AuthMessage />}
    </>
  )
}
