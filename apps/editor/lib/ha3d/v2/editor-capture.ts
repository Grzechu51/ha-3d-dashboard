import type { SnapshotPipeline } from '@pascal-app/viewer'
import type { Camera } from 'three'

export function createEditorCapture(
  camera: Camera,
  size: () => { width: number; height: number },
  render: (camera: Camera, width: number, height: number, transparent: boolean) => Uint8Array,
): SnapshotPipeline {
  let captureCamera = camera
  let transparent = false
  return {
    applyEnvironment(options) {
      captureCamera = options.camera
      transparent = options.transparent
    },
    async capture({ captureMode, cropRegion, standardSize, mime }) {
      const { width, height } = size()
      const pixels = render(captureCamera, width, height, transparent)
      const flipped = new Uint8ClampedArray(pixels.length)
      for (let y = 0; y < height; y++)
        flipped.set(
          pixels.subarray((height - y - 1) * width * 4, (height - y) * width * 4),
          y * width * 4,
        )
      const source = new OffscreenCanvas(width, height)
      source.getContext('2d')!.putImageData(new ImageData(flipped, width, height), 0, 0)
      let x = 0,
        y = 0,
        w = width,
        h = height
      if (captureMode === 'area' && cropRegion) {
        x = Math.round(cropRegion.x * width)
        y = Math.round(cropRegion.y * height)
        w = Math.max(1, Math.round(cropRegion.width * width))
        h = Math.max(1, Math.round(cropRegion.height * height))
      }
      let outW: number, outH: number
      if (captureMode === 'viewport' || captureMode === 'area') {
        const scale = Math.min(1, 2048 / Math.max(w, h))
        outW = Math.max(1, Math.round(w * scale))
        outH = Math.max(1, Math.round(h * scale))
      } else {
        outW = standardSize?.w ?? 1920
        outH = standardSize?.h ?? 1080
        const aspect = outW / outH
        if (w / h > aspect) {
          const next = h * aspect
          x += (w - next) / 2
          w = next
        } else {
          const next = w / aspect
          y += (h - next) / 2
          h = next
        }
      }
      const output = new OffscreenCanvas(outW, outH)
      output.getContext('2d')!.drawImage(source, x, y, w, h, 0, 0, outW, outH)
      const blob = await output.convertToBlob({ type: mime ?? 'image/webp', quality: 0.9 })
      return { blob, outW, outH }
    },
    dispose() {},
  }
}
