import { DEFAULT_SPRAY_DISTANCE_METERS, type SprinklerSettings } from './sprinkler-asset'

export const SPRINKLER_WATER_COLOR = '#75d9f2'
export const SPRINKLER_WATER_OPACITY = 0.78
const RADIANS = Math.PI / 180
const FRAME_RATE = 24
const NOZZLE_RADIUS = 0.042

export function sprinklerYaw(
  time: number,
  { sector, speed }: Pick<SprinklerSettings, 'sector' | 'speed'>,
): number {
  if (sector === 0) return 0
  if (sector === 360) return ((time * speed) % 360) * RADIANS
  const phase = (time * speed * Math.PI) / sector
  return (-sector * RADIANS * Math.cos(phase)) / 2
}

export class SprinklerMotion {
  private travel = 0
  private waterTime = 0
  private frame = -1
  spraying = false

  get extension() {
    return this.travel * this.travel * (3 - 2 * this.travel)
  }

  get time() {
    return this.waterTime
  }

  advance(running: boolean, delta: number, visible: boolean) {
    const step = Math.min(delta, 0.1)
    this.travel = Math.min(1, Math.max(0, this.travel + step * (running ? 3.3 : -4.8)))
    this.spraying = running && this.travel >= 0.68 && visible
    if (!running) {
      this.waterTime = 0
      this.frame = -1
    }
    if (!this.spraying) return false
    this.waterTime += step
    const frame = Math.floor(this.waterTime * FRAME_RATE)
    if (frame === this.frame) return false
    this.frame = frame
    return true
  }
}

const jets = [
  { side: 0, reach: 1, lift: 0.46, core: 0.6, drops: 17 },
  { side: -0.13, reach: 0.74, lift: 0.29, core: 0.46, drops: 12 },
] as const

type Jet = (typeof jets)[number]
type Strip = { jet: Jet; steps: number; drop?: number }

export function createSprinklerWater() {
  const strips: Strip[] = jets.flatMap((jet) => [
    { jet, steps: 10 },
    ...Array.from({ length: jet.drops }, (_, drop) => ({ jet, steps: 2, drop })),
  ])
  const triangles: number[] = []
  let vertex = 0
  for (const { steps } of strips) {
    for (let plane = 0; plane < 2; plane++) {
      for (let step = 0; step < steps; step++) {
        const a = vertex + step * 2
        triangles.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
      }
      vertex += (steps + 1) * 2
    }
  }
  const positions = new Float32Array(vertex * 3)
  const indices = Uint16Array.from(triangles)

  function update(time: number, settings: SprinklerSettings) {
    const scale = Math.sqrt(settings.distance / DEFAULT_SPRAY_DISTANCE_METERS)
    const flight = 0.82 * scale
    const lift = Math.min(2.8, scale)
    const emittedPhase = Math.min(1, time / flight)
    let offset = 0
    for (const { jet, steps, drop } of strips) {
      const phaseOffset = drop === undefined ? 0 : (drop + jet.side) / jet.drops
      const phase = (time / flight + phaseOffset + 1) % 1
      const lead = drop === undefined ? 0 : 0.27 + 0.7 * phase
      const length = drop === undefined ? jet.core : 0.038 + 0.016 * (drop % 3)
      const drift = drop === undefined ? 0 : 0.02 * Math.sin(drop * 8.45)
      const reach = jet.reach * (settings.distance - NOZZLE_RADIUS)
      for (const vertical of [false, true]) {
        for (let step = 0; step <= steps; step++) {
          const along = step / steps
          const t = Math.min(lead + length * along, emittedPhase)
          // Each point keeps the heading the nozzle had when that water left it.
          const angle = sprinklerYaw(Math.max(0, time - flight * t), settings) - jet.side - drift
          const dx = Math.cos(angle)
          const dz = -Math.sin(angle)
          const radius = NOZZLE_RADIUS + reach * t
          const y = 0.018 * (1 - t) + 4 * jet.lift * lift * t * (1 - t) - 0.092 * t
          const width =
            drop === undefined ? 0.015 * (1 - 0.88 * along) : 0.009 * Math.sin(Math.PI * along)
          for (const side of [-1, 1]) {
            const cross = side * width
            positions[offset++] = dx * radius + (vertical ? 0 : dz * cross)
            positions[offset++] = y + (vertical ? cross : 0)
            positions[offset++] = dz * radius - (vertical ? 0 : dx * cross)
          }
        }
      }
    }
  }

  return { positions, indices, update }
}
