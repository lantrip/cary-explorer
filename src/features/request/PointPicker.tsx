// A small map for choosing where a place is: tap to put the pin, tap again to move it. Keyboard: arrows pan, a button pins the middle.
import { useEffect, useRef, useState } from 'react'
import 'ol/ol.css'
import OLMap from 'ol/Map'
import View from 'ol/View'
import Feature from 'ol/Feature'
import Point from 'ol/geom/Point'
import VectorLayer from 'ol/layer/Vector'
import VectorSource from 'ol/source/Vector'
import { Circle as CircleStyle, Fill, Stroke, Style } from 'ol/style'
import { defaults as defaultControls } from 'ol/control'
import { fromLonLat, toLonLat } from 'ol/proj'
import { ACTION_BUTTON } from '../../lib/styles'
import { createBasemapLayer } from '../map/basemap'
import { fieldId, type LonLat } from './form'

const CARY: LonLat = [-78.7811, 35.7915]
const PIN = new Style({ image: new CircleStyle({ radius: 9, fill: new Fill({ color: '#1F6F5C' }), stroke: new Stroke({ color: '#fff', width: 3 }) }) })
const round = (c: number[]): LonLat => [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5]

interface Props {
  point: LonLat | null
  onPick: (p: LonLat | null) => void
  /** Move focus to the map when it appears (the button that opened it is gone). */
  focusOnOpen?: boolean
  invalid?: boolean
}

export function PointPicker({ point, onPick, focusOnOpen, invalid }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<OLMap | null>(null)
  const pick = useRef(onPick)
  const [source] = useState(() => new VectorSource())
  const first = useRef(point)

  useEffect(() => {
    pick.current = onPick
  })

  useEffect(() => {
    if (focusOnOpen) box.current?.focus()
  }, [focusOnOpen])

  useEffect(() => {
    const m = new OLMap({
      target: box.current ?? undefined,
      controls: defaultControls({ rotate: false, attributionOptions: { collapsible: false } }),
      layers: [createBasemapLayer(), new VectorLayer({ source, style: PIN })],
      view: new View({ center: fromLonLat(first.current ?? CARY), zoom: first.current ? 15 : 12 }),
    })
    m.on('singleclick', (e) => pick.current(round(toLonLat(e.coordinate))))
    map.current = m
    return () => {
      m.setTarget(undefined)
      m.dispose()
      map.current = null
    }
  }, [source])

  useEffect(() => {
    source.clear()
    if (point) source.addFeature(new Feature(new Point(fromLonLat(point))))
  }, [source, point])

  return (
    <div className="space-y-2">
      <div
        ref={box}
        id={fieldId('point')}
        role="application"
        tabIndex={0}
        aria-describedby={invalid ? `${fieldId('point')}-err` : undefined}
        aria-label="Map for choosing a point. Tap to put the pin. With a keyboard, use the arrow keys to move the map, then the button below to pin the middle."
        className="cary-map h-60 w-full overflow-hidden rounded-control border border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-link focus-visible:ring-offset-2"
      />
      <p role="status" className="text-sm text-ink-soft">{point ? `Point chosen: ${point[1].toFixed(5)}, ${point[0].toFixed(5)}` : 'No point chosen yet.'}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={ACTION_BUTTON} onClick={() => map.current && pick.current(round(toLonLat(map.current.getView().getCenter() ?? fromLonLat(CARY))))}>
          Put the pin in the middle
        </button>
        {point && (
          <button type="button" className={ACTION_BUTTON} onClick={() => pick.current(null)}>
            Remove point
          </button>
        )}
      </div>
    </div>
  )
}
