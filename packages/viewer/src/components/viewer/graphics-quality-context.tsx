import { createContext, useContext } from 'react'
import type { GraphicsQualitySettings } from '../../lib/graphics-quality'

export const GraphicsQualityContext = createContext<GraphicsQualitySettings | null>(null)
export function useGraphicsQuality() {
  return useContext(GraphicsQualityContext)
}
