type Vector = readonly [number, number, number]
export type AirflowDevice = 'airConditioner' | 'fan' | 'ventilation'
export type AirflowTone = 'cool' | 'warm' | 'neutral'
export type Airflow = { strength: number; tone: AirflowTone }

export const AIRFLOW_OPACITY = 0.63
export const AIRFLOW_COLORS: Readonly<Record<AirflowTone, string>> = {
  cool: '#2699fa',
  warm: '#ff7a36',
  neutral: '#69aebc',
}

export function airflowOpacity(kind: AirflowDevice) {
  return kind === 'airConditioner' ? 0.84 : AIRFLOW_OPACITY
}

const layouts: Record<
  AirflowDevice,
  {
    outlets: readonly Vector[]
    direction: Vector
    side: Vector
    cross: Vector
    length: number
    width: number
  }
> = {
  airConditioner: {
    outlets: [-0.31, -0.155, 0, 0.155, 0.31].map((x) => [x, 0.025, 0.232]),
    direction: [0, -0.46, 0.89],
    side: [1, 0, 0],
    cross: [0, 0.85, 0.52],
    length: 1.95,
    width: 0.055,
  },
  fan: {
    outlets: [
      [0.129, 0.28, -0.14],
      [0.129, 0.35, -0.065],
      [0.129, 0.24, 0],
      [0.129, 0.35, 0.065],
      [0.129, 0.28, 0.14],
    ],
    direction: [1, 0.04, 0],
    side: [0, 0, 1],
    cross: [0, 1, 0],
    length: 1.43,
    width: 0.019,
  },
  ventilation: {
    outlets: [
      [-0.09, 0.675, 0.148],
      [-0.06, 0.675, 0.148],
      [0.06, 0.675, 0.148],
      [0.09, 0.675, 0.148],
    ],
    direction: [0, 0.95, 0.31],
    side: [1, 0, 0],
    cross: [0, -0.31, 0.95],
    length: 0.78,
    width: 0.012,
  },
}

export function hasAirflow(kind: string): kind is AirflowDevice {
  return Object.hasOwn(layouts, kind)
}

const SEGMENTS = 4
const PACKETS = 3
const FRAME_RATE = 24

export function createAirflow(kind: AirflowDevice) {
  const { outlets, direction, side, cross, length, width } = layouts[kind]
  const isClimate = kind === 'airConditioner'
  const segmentCount = isClimate ? 8 : SEGMENTS
  const strips = outlets.length * PACKETS * 2
  const positions = new Float32Array(strips * (segmentCount + 1) * 6)
  const indices = new Uint16Array(strips * segmentCount * 6)
  for (let strip = 0; strip < strips; strip++) {
    for (let step = 0; step < segmentCount; step++) {
      const start = (strip * (segmentCount + 1) + step) * 2
      indices.set(
        [start, start + 1, start + 2, start + 2, start + 1, start + 3],
        (strip * segmentCount + step) * 6,
      )
    }
  }

  let elapsed = 0
  let phase = 0
  let frame = -1
  return {
    positions,
    indices,
    visible: false,
    advance(delta: number, strength: number, visible: boolean, tone: AirflowTone = 'neutral') {
      this.visible = strength > 0 && visible
      if (strength <= 0) {
        elapsed = phase = 0
        frame = -1
      }
      if (!this.visible) return false
      const step = Math.min(0.1, Math.max(0, delta))
      elapsed += step
      phase = (phase + step * (0.42 + 0.7 * strength)) % 1
      const nextFrame = Math.floor(elapsed * FRAME_RATE)
      if (nextFrame === frame) return false
      frame = nextFrame
      const reach = (0.51 + 0.49 * strength) * length
      const temperatureDrift = isClimate
        ? tone === 'warm'
          ? 0.26
          : tone === 'cool'
            ? -0.19
            : 0
        : 0
      let offset = 0
      for (const [lane, outlet] of outlets.entries()) {
        const laneOffset = lane - (outlets.length - 1) / 2
        for (let packet = 0; packet < PACKETS; packet++) {
          const lead = (phase + packet / PACKETS + lane * (isClimate ? 0.028 : 0.067)) % 1
          for (const plane of [side, cross]) {
            for (let segment = 0; segment <= segmentCount; segment++) {
              const u = segment / segmentCount
              const t = Math.min(1, lead + (isClimate ? 0.31 : 0.23) * u)
              const spread = isClimate
                ? t *
                  (0.096 * laneOffset + 0.075 * Math.sin(13 * t - phase * Math.PI * 2 + lane * 0.3))
                : t * (0.034 * laneOffset + 0.029 * Math.sin(t * 8 + lane))
              const rise =
                (isClimate ? 0.12 : 0.04) * Math.sin(t * Math.PI) + temperatureDrift * t * t
              const edge = width * Math.sin(Math.PI * u) * Math.sin(Math.PI * t)
              for (const sign of [-1, 1]) {
                for (let axis = 0; axis < 3; axis++) {
                  positions[offset++] =
                    outlet[axis]! +
                    direction[axis]! * reach * t +
                    side[axis]! * spread +
                    cross[axis]! * rise +
                    plane[axis]! * edge * sign
                }
              }
            }
          }
        }
      }
      return true
    },
  }
}
