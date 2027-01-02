import { createContext, useContext } from 'react';
import { useTendo } from '../state/store';
import { themeFor, type Palette, type SurfaceName, type Theme } from './tokens';

/** Which surface the current component sits on. Set by `Surface` in ui/kit. */
export const SurfaceContext = createContext<SurfaceName>('ground');

export function useTheme(): Theme {
  const name = useTendo(s => s.settings?.theme);
  const pureBlack = useTendo(s => s.settings?.pureBlack);
  return themeFor(name, pureBlack);
}

/** Colours for the surface this component is drawn on, or for a named one. */
export function usePalette(surface?: SurfaceName): Palette {
  const here = useContext(SurfaceContext);
  return useTheme()[surface ?? here];
}
