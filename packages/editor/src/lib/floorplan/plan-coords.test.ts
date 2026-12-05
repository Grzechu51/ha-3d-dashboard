import { afterEach, expect, test } from 'bun:test'
import { clientToPlan } from './plan-coords'

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
const scenes: { isConnected: boolean }[] = []
afterEach(() => {
  for (const scene of scenes) scene.isConnected = false
  scenes.length = 0
  if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
  else Reflect.deleteProperty(globalThis, 'document')
})

function scene() {
  const value = {
    isConnected: true,
    ownerSVGElement: {
      createSVGPoint: () => ({
        x: 0,
        y: 0,
        matrixTransform(matrix: { a: number; d: number; e: number; f: number }) {
          return { x: this.x * matrix.a + matrix.e, y: this.y * matrix.d + matrix.f }
        },
      }),
    },
    getScreenCTM: () => ({ inverse: () => ({ a: 0.5, d: 0.25, e: -10, f: 5 }) }),
  }
  scenes.push(value)
  return value
}
function root(target: unknown = null, shadows: unknown[] = []) {
  return {
    querySelector: () => target,
    querySelectorAll: () => shadows.map((shadowRoot) => ({ shadowRoot })),
  }
}
function mount(document: unknown) {
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true })
}

test('standalone plan conversion uses the inverse screen transform', () => {
  mount(root(scene()))
  expect(clientToPlan(200, 160)).toEqual([90, 45])
})

test('embedded plan conversion crosses nested open shadow roots and refreshes a removed scene', () => {
  const first = scene(),
    second = scene()
  const panel = root(first)
  mount(root(null, [root(null, [panel])]))
  expect(clientToPlan(200, 160)).toEqual([90, 45])
  first.isConnected = false
  panel.querySelector = () => second
  second.getScreenCTM = () => ({ inverse: () => ({ a: 1, d: 1, e: 3, f: 4 }) })
  expect(clientToPlan(20, 30)).toEqual([23, 34])
})

test('missing plans and plans without a screen transform do not start a drag', () => {
  mount(root())
  expect(clientToPlan(10, 20)).toBeNull()
  const missingTransform = scene()
  missingTransform.getScreenCTM = () => null as never
  mount(root(missingTransform))
  expect(clientToPlan(10, 20)).toBeNull()
})
