// True when any theme is off or any layer differs from its default: when "Reset" shows (town and amenities are not part of it).
import { useAppStore } from '../../store/useAppStore'
import { isFilterChanged } from './layerSelection'

export function useFilterChanged(): boolean {
  return useAppStore((s) => isFilterChanged(s.activeThemes, s.layerOverrides))
}
