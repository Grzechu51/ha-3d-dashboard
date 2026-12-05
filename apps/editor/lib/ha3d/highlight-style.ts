export const HIGHLIGHT_CONTOUR = {
  samples: [
    [-0.25, -0.25],
    [0.25, -0.25],
    [-0.25, 0.25],
    [0.25, 0.25],
  ],
  directions: [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [Math.SQRT1_2, Math.SQRT1_2],
    [-Math.SQRT1_2, Math.SQRT1_2],
    [Math.SQRT1_2, -Math.SQRT1_2],
    [-Math.SQRT1_2, -Math.SQRT1_2],
  ],
  radii: [1.5, 2, 3.5],
  color: [1, 0.69, 0.1],
  selectedColor: [1, 0.82, 0.4],
  threshold: 0.002,
} as const

export function getHa3dSilhouetteSize(width: number, height: number, dpr: number, maxEdge: number) {
  const scale = Math.min(Math.max(1, dpr), maxEdge / Math.max(1, width, height))
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))] as const
}
