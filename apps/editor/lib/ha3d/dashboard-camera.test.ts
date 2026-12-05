import { describe, expect, test } from 'bun:test'
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three'
import { resolveHa3dDashboardCameraPose } from './dashboard-camera'

const presets = ['fit', 'iso', 'top', 'front', 'right'] as const
const frustum = { aspect: 16 / 9, fov: 50, near: 0.1, projection: 'perspective' } as const
const bounds = { center: [5, 2, -3], size: [10, 4, 6] } as const

describe('HA 3D dashboard camera framing', () => {
  for (const projection of ['perspective', 'orthographic'] as const) {
    for (const aspect of [16 / 9, 4 / 3, 9 / 16]) {
      for (const fov of [30, 50, 80]) {
        test(`${projection} ${aspect} FOV ${fov}: all corners fit after level and viewport changes`, () => {
          for (const preset of presets) {
            for (const subject of [
              bounds,
              { center: [5, 12, -3], size: [40, 14, 7] } as const,
              bounds,
            ]) {
              const pose = resolveHa3dDashboardCameraPose(subject, preset, {
                ...frustum,
                projection,
                aspect,
                fov,
              })
              expect(pose).not.toBeNull()
              if (!pose) throw new Error('Missing framing pose')
              expect(pose.target).toEqual(subject.center)
              const camera =
                projection === 'perspective'
                  ? new PerspectiveCamera(fov, aspect, 0.1, 10000)
                  : new OrthographicCamera(
                      -pose.viewWidth / 2,
                      pose.viewWidth / 2,
                      pose.viewWidth / (2 * aspect),
                      -pose.viewWidth / (2 * aspect),
                      0.1,
                      10000,
                    )
              camera.position.set(...pose.position)
              camera.lookAt(...pose.target)
              camera.updateMatrixWorld(true)
              let extent = 0
              for (const x of [-1, 1])
                for (const y of [-1, 1])
                  for (const z of [-1, 1]) {
                    const corner = new Vector3(
                      subject.center[0] + (x * subject.size[0]) / 2,
                      subject.center[1] + (y * subject.size[1]) / 2,
                      subject.center[2] + (z * subject.size[2]) / 2,
                    ).project(camera)
                    extent = Math.max(extent, Math.abs(corner.x), Math.abs(corner.y))
                    expect(Math.abs(corner.x)).toBeLessThanOrEqual(0.920001)
                    expect(Math.abs(corner.y)).toBeLessThanOrEqual(0.920001)
                    expect(Math.abs(corner.z)).toBeLessThan(1)
                  }
              expect(extent).toBeGreaterThanOrEqual(0.919999)
            }
          }
        })
      }
    }
  }
  test('directions retain the preset world axes', () => {
    const front = resolveHa3dDashboardCameraPose(bounds, 'front', frustum)
    const right = resolveHa3dDashboardCameraPose(bounds, 'right', frustum)
    const top = resolveHa3dDashboardCameraPose(bounds, 'top', frustum)
    expect(front?.position[0]).toBe(5)
    expect(front?.position[2]).toBeGreaterThan(-3)
    expect(right?.position[2]).toBe(-3)
    expect(right?.position[0]).toBeGreaterThan(5)
    expect(top?.position[0]).toBe(5)
    expect(top?.position[1]).toBeGreaterThan(2)
    expect(Math.abs((top?.position[2] ?? 0) + 3)).toBeLessThan(0.01)
  })
  test('rejects invalid bounds and frusta without moving the camera', () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      expect(
        resolveHa3dDashboardCameraPose({ ...bounds, center: [value, 0, 0] }, 'fit', frustum),
      ).toBeNull()
      expect(
        resolveHa3dDashboardCameraPose({ ...bounds, size: [value, 1, 1] }, 'fit', frustum),
      ).toBeNull()
      expect(
        resolveHa3dDashboardCameraPose(bounds, 'fit', { ...frustum, aspect: value }),
      ).toBeNull()
    }
    expect(
      resolveHa3dDashboardCameraPose({ ...bounds, size: [-1, 1, 1] }, 'fit', frustum),
    ).toBeNull()
    expect(
      resolveHa3dDashboardCameraPose({ ...bounds, size: [0, 0, 0] }, 'fit', frustum),
    ).toBeNull()
    for (const fov of [0, 180, Infinity])
      expect(resolveHa3dDashboardCameraPose(bounds, 'fit', { ...frustum, fov })).toBeNull()
  })
})

test('Viewer ortho camera with negative near applies every HA preset', () => {
  const camera = new OrthographicCamera(-500, 500, 300, -300, -1000, 1000)
  for (const preset of presets) {
    const pose = resolveHa3dDashboardCameraPose(bounds, preset, {
      ...frustum,
      projection: 'orthographic',
      near: camera.near,
    })
    expect(pose).not.toBeNull()
    expect(pose!.viewWidth).toBeLessThan(30)
  }
})
