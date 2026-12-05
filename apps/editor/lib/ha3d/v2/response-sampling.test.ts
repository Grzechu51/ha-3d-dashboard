import { expect, test } from 'bun:test'
import { responseWeight, StaticOcclusion, type SurfaceTriangle } from './occlusion'
import { preparePatch, sampleSurface, windowHasSky } from './response-sampling'

test('window exposure requires a real aperture and a clear exterior path', () => {
  const pane = {
    position: [0, 1.5, 0] as [number, number, number],
    normal: [1, 0, 0] as [number, number, number],
    area: 1,
  }
  const full = new StaticOcclusion([
    { a: [0, 0, -3], b: [0, 3, -3], c: [0, 3, 3], kind: 'wall' },
    { a: [0, 0, -3], b: [0, 3, 3], c: [0, 0, 3], kind: 'wall' },
  ])
  expect(windowHasSky(pane, full, 20)).toBe(false)
  expect(windowHasSky(pane, new StaticOcclusion([]), 20)).toBe(true)
  const enclosed = new StaticOcclusion(
    [-2, 2].flatMap((x) =>
      full.triangles.map((t) => ({
        ...t,
        a: [x, t.a[1], t.a[2]] as [number, number, number],
        b: [x, t.b[1], t.b[2]] as [number, number, number],
        c: [x, t.c[1], t.c[2]] as [number, number, number],
      })),
    ),
  )
  expect(windowHasSky(pane, enclosed, 20)).toBe(false)
})

function grid(polygon?: [number, number, number][], step = 0.5) {
  const triangles: SurfaceTriangle[] = []
  for (let x = -2; x < 2; x += step)
    for (let z = -2; z < 2; z += step) {
      const a: [number, number, number] = [x, 0, z],
        b: [number, number, number] = [x + step, 0, z],
        c: [number, number, number] = [x, 0, z + step],
        d: [number, number, number] = [x + step, 0, z + step]
      triangles.push({ a, b: c, c: b, kind: 'slab' }, { a: b, b: c, c: d, kind: 'slab' })
    }
  return sampleSurface(triangles, polygon)
}

test('room feather uses physical boundary distance and remains independent of sample order', () => {
  const polygon: [number, number, number][] = [
    [0, 0, 0],
    [4, 0, 0],
    [4, 0, 4],
    [0, 0, 4],
  ]
  const t: SurfaceTriangle = { a: [0, 0, 2], b: [0.4, 0, 2], c: [2, 0, 2], kind: 'slab' }
  const first = sampleSurface([t], polygon),
    second = sampleSurface([{ ...t, a: t.c, c: t.a }], polygon)
  const value = (s: typeof first, x: number) => s.feather[s.points.findIndex((p) => p[0] === x)]
  expect(value(first, 0)).toBe(0)
  expect(value(first, 0.4)).toBeCloseTo(0.25)
  expect(value(first, 2)).toBe(1)
  expect(value(second, 0.4)).toBe(value(first, 0.4))
  expect(value(second, 2)).toBe(value(first, 2))
})

test('shared probes are traced once and adjacent triangles agree along the lit/shadow boundary', () => {
  const surface = grid()
  const wall = new StaticOcclusion([
    { a: [0, 0, -3], b: [0, 3, -3], c: [0, 3, 3], kind: 'wall' },
    { a: [0, 0, -3], b: [0, 3, 3], c: [0, 0, 3], kind: 'wall' },
  ])
  let calls = 0
  const patch = preparePatch(surface, [-1, 2, 0], 8, {
    blocked: (a, b) => {
      calls++
      return wall.blocked(a, b)
    },
  })
  expect(calls).toBeLessThanOrEqual(surface.points.length)
  expect(calls).toBeLessThan(surface.cells.length)
  expect(patch.values.some((v) => v > 0)).toBe(true)
  const shared = new Map<number, number>()
  patch.values.forEach((value, vertex) => {
    const cell = Math.floor(vertex / 3),
      id = surface.cells[cell * 7 + (vertex % 3)],
      p = surface.points[id]
    if (shared.has(id)) expect(value).toBe(shared.get(id)!)
    shared.set(id, value)
    if (p[0] >= 0 || surface.boundary[id]) expect(value).toBe(0)
  })
  expect(patch.blockedCells).toBeGreaterThan(0)
})

test('prepared weights do not depend on triangle traversal order', () => {
  const surface = grid(),
    empty = new StaticOcclusion([])
  const first = preparePatch(surface, [0, 2, 0], 8, empty)
  const reversed = {
    ...surface,
    cells: new Uint32Array(
      Array.from({ length: surface.cells.length / 7 }, (_, i) =>
        Array.from(surface.cells.slice(i * 7, i * 7 + 7)),
      )
        .reverse()
        .flat(),
    ),
  }
  const second = preparePatch(reversed, [0, 2, 0], 8, empty)
  const byPoint = (s: typeof surface, values: Float32Array) => {
    const result = new Map<number, number>()
    values.forEach((v, i) => {
      result.set(s.cells[Math.floor(i / 3) * 7 + (i % 3)], v)
    })
    return [...result.entries()].sort((a, b) => a[0] - b[0])
  }
  expect(byPoint(surface, first.values)).toEqual(byPoint(reversed, second.values))
})

test('coarse/fine triangle joins and float roundoff do not invent dark interior boundaries', () => {
  const surface = sampleSurface([
    { a: [0, 0, 0], b: [-2, 0, -2], c: [-2, 0, 2], kind: 'slab' },
    { a: [0, 0, 0], b: [-2, 0, 2], c: [0, 0, 2], kind: 'slab' },
    { a: [0, 0, 0], b: [0, 0, -2], c: [-2, 0, -2], kind: 'slab' },
    { a: [0.00000001, 0, -2], b: [0, 0, 2], c: [2, 0, -2], kind: 'slab' },
    { a: [2, 0, -2], b: [0, 0, 2], c: [2, 0, 2], kind: 'slab' },
  ])
  const center = surface.points.findIndex((p) => p[0] === 0 && p[2] === 0)
  expect(surface.boundary[center]).toBe(0)
  const patch = preparePatch(surface, [0, 2, 0], 6, new StaticOcclusion([]))
  const values = [...patch.values].filter(
    (_, vertex) => surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)] === center,
  )
  expect(values.length).toBeGreaterThan(1)
  for (const value of values)
    expect(value).toBeCloseTo(responseWeight([0, 2, 0], surface.points[center], 6))
})

test('line response illuminates both ends without extra rays per probe and still respects walls', () => {
  const surface = grid(),
    path: [[number, number, number], [number, number, number]] = [
      [-1.5, 2, 0],
      [1.5, 2, 0],
    ]
  let rays = 0
  const patch = preparePatch(
    surface,
    [0, 2, 0],
    6,
    {
      blocked: () => {
        rays++
        return false
      },
    },
    6,
    path,
  )
  expect(rays).toBeLessThanOrEqual(surface.points.length)
  const at = (x: number) =>
    [...patch.values].filter((_, vertex) => {
      const p = surface.points[surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]]
      return p[0] === x && p[2] === 0
    })[0]
  expect(at(-1)).toBeGreaterThan(2)
  expect(at(1)).toBeCloseTo(at(-1))
  const shadow = preparePatch(surface, [0, 2, 0], 6, { blocked: (_, end) => end[0] >= 0 }, 6, path)
  shadow.values.forEach((value, vertex) => {
    const p = surface.points[surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]]
    if (p[0] >= 0) expect(value).toBe(0)
  })
})

test('shadow edges fade inside the visible side without brightening blocked probes', () => {
  const surface = grid()
  const patch = preparePatch(surface, [-1, 2, 0], 6, { blocked: (_, end) => end[0] >= 0 })
  const vertex = [...patch.values].findIndex((value, vertex) => {
    const p = surface.points[surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]]
    return value > 0 && p[0] === -1 && p[2] === 0
  })
  expect(vertex).toBeGreaterThanOrEqual(0)
  const p = surface.points[surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]]
  expect(patch.values[vertex]).toBeLessThan(responseWeight([-1, 2, 0], p, 6) * 0.95)
})

test('a corner LED follows its two arms rather than a diagonal shortcut and traces each probe at most once', () => {
  const surface = grid()
  const path: [number, number, number][] = [
    [-1.5, 2, -1.5],
    [1.5, 2, -1.5],
    [1.5, 2, 1.5],
  ]
  let calls = 0
  const corner = preparePatch(
    surface,
    [1.5, 2, -1.5],
    6,
    {
      blocked: () => {
        calls++
        return false
      },
    },
    6,
    path,
  )
  expect(calls).toBeLessThanOrEqual(surface.points.length)
  const diagonal = preparePatch(surface, [0, 2, 0], 6, { blocked: () => false }, 6, [
    path[0],
    path[2],
  ])
  const at = (values: Float32Array, x: number, z: number) =>
    [...values].find((_, vertex) => {
      const p = surface.points[surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]]
      return p[0] === x && p[2] === z
    })!
  expect(at(corner.values, 0, 0)).toBeLessThan(at(diagonal.values, 0, 0) * 0.6)
  expect(at(corner.values, 0, -1)).toBeGreaterThan(at(corner.values, 0, 0))
  expect(at(corner.values, 1, 0)).toBeCloseTo(at(corner.values, 0, -1))
})

test('lamp contact reaches room edges and corners without the room feather or a false shadow strip', () => {
  const surface = grid([
    [-2, 0, -2],
    [2, 0, -2],
    [2, 0, 2],
    [-2, 0, 2],
  ])
  const source: [number, number, number] = [-1.8, 1.3, -1.8]
  const occlusion = {
    blocked: (_: unknown, end: [number, number, number]) => end[0] === -2 || end[2] === -2,
  }
  const patch = preparePatch(surface, source, 6, occlusion, 1, undefined, 'contact')
  const at = (x: number, z: number) =>
    [...patch.values].filter((_, vertex) => {
      const point = surface.points[surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]]
      return point[0] === x && point[2] === z
    })
  expect(at(-1.5, -1.5).every((value) => value > 0.5)).toBe(true)
  expect(at(-2, -2).every((value) => value === 0)).toBe(true)
  const clear = preparePatch(surface, source, 6, { blocked: () => false }, 1, undefined, 'contact')
  expect(clear.values.some((value) => value > 0)).toBe(true)
  const shadow = preparePatch(
    surface,
    source,
    6,
    { blocked: (_, end) => end[0] >= 0 },
    1,
    undefined,
    'contact',
  )
  shadow.values.forEach((value, vertex) => {
    const point = surface.points[surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]]
    if (point[0] >= 0) expect(value).toBe(0)
  })
})

test('visible receiver edges and corners keep the same light falloff as the interior', () => {
  const surface = grid(undefined, 0.25)
  const source: [number, number, number] = [-1.8, 1.3, 0]
  const occlusion = { blocked: () => false }
  const contact = preparePatch(surface, source, 6, occlusion, 1, undefined, 'contact')
  const feathered = preparePatch(surface, source, 6, occlusion)
  let litEdges = 0
  contact.values.forEach((value, vertex) => {
    const id = surface.cells[Math.floor(vertex / 3) * 7 + (vertex % 3)]
    const expected = responseWeight(source, surface.points[id], 6)
    expect(value).toBeCloseTo(expected, 6)
    if (surface.boundary[id] && expected > 0) {
      litEdges++
      expect(feathered.values[vertex]).toBe(0)
    }
  })
  expect(litEdges).toBeGreaterThan(0)
})

test('an edge buried in a wall stays dark without fading the visible floor next to it', () => {
  const surface = grid(undefined, 0.25)
  const source: [number, number, number] = [-1.65, 1.3, 0]
  const patch = preparePatch(
    surface,
    source,
    6,
    { blocked: (_, end) => end[0] <= -2 },
    1,
    undefined,
    'contact',
  )
  const at = (x: number) => {
    const point = surface.points.findIndex((p) => p[0] === x && p[2] === 0)
    const vertex = patch.values.findIndex(
      (_, index) => surface.cells[Math.floor(index / 3) * 7 + (index % 3)] === point,
    )
    return { point: surface.points[point], value: patch.values[vertex] }
  }
  expect(at(-2).value).toBe(0)
  const near = at(-1.75)
  expect(near.value).toBeCloseTo(responseWeight(source, near.point, 6), 6)
})

test('contact preserves linear light at a visible door jamb and leaves a wall shadow across the opening', () => {
  const floor = grid(undefined, 0.25)
  const wall: SurfaceTriangle[] = [
    { a: [-2, 0, 0], b: [-2, 2.5, 0], c: [-0.5, 0, 0], kind: 'wall' },
    { a: [-2, 2.5, 0], b: [-0.5, 2.5, 0], c: [-0.5, 0, 0], kind: 'wall' },
  ]
  const front = sampleSurface(wall, undefined, [0, 0, 1])
  const occlusion = new StaticOcclusion(wall)
  const path: [number, number, number][] = [
    [-1.15, 1.6, 0.5],
    [-0.68, 1.6, 0.5],
  ]
  const frontPatch = preparePatch(front, path[0], 6, occlusion, 1, path, 'contact')
  const edgeValues = [...frontPatch.values].filter((_, index) => {
    const point = front.points[front.cells[Math.floor(index / 3) * 7 + (index % 3)]]
    return point[0] === -0.5
  })
  expect(edgeValues.length).toBeGreaterThan(0)
  expect(Math.min(...edgeValues)).toBeGreaterThan(0)

  const patch = preparePatch(floor, path[0], 6, occlusion, 1, path, 'contact')
  const at = (x: number) =>
    [...patch.values].find((_, index) => {
      const p = floor.points[floor.cells[Math.floor(index / 3) * 7 + (index % 3)]]
      return p[0] === x && p[2] === -1
    })!
  expect(at(-1.25)).toBe(0)
  expect(at(1)).toBeGreaterThan(0)
})
