export type PreviewFrame = {
  frameMs: number
  cpuSubmitMs: number
  drawCalls: number
  renderedTriangles: number
}

export function frameSummary(frames: PreviewFrame[]) {
  const mean = (values: number[]) =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  const times = frames.map((f) => f.frameMs).sort((a, b) => a - b)
  const meanFrameMs = mean(times)
  return {
    frames: frames.length,
    meanFrameMs,
    p95FrameMs: times[Math.ceil(times.length * 0.95) - 1] ?? null,
    fps: meanFrameMs ? 1000 / meanFrameMs : null,
    cpuSubmitMs: mean(frames.map((f) => f.cpuSubmitMs)),
    drawCalls: mean(frames.map((f) => f.drawCalls)),
    renderedTriangles: mean(frames.map((f) => f.renderedTriangles)),
  }
}

export class PreviewDiagnostics {
  private calls = 0
  private triangles = 0
  private restore: (() => void)[] = []
  private recent: PreviewFrame[] = []
  private recording: {
    frames: PreviewFrame[]
    end: number
    resolve: (value: ReturnType<typeof frameSummary>) => void
    reject: (error: Error) => void
  } | null = null
  constructor(gl: WebGL2RenderingContext) {
    for (const [name, instancesAt] of [
      ['drawElements', null],
      ['drawArrays', null],
      ['drawElementsInstanced', 4],
      ['drawArraysInstanced', 3],
    ] as const) {
      const original = gl[name]
      const bound = original.bind(gl) as (...args: number[]) => void
      const wrapped = (...args: number[]) => {
        this.calls++
        if (args[0] === gl.TRIANGLES)
          this.triangles +=
            ((args[name.startsWith('drawArrays') ? 2 : 1] ?? 0) / 3) *
            (instancesAt === null ? 1 : (args[instancesAt] ?? 0))
        bound(...args)
      }
      Object.assign(gl, { [name]: wrapped })
      this.restore.push(() => Object.assign(gl, { [name]: original }))
    }
  }
  begin() {
    this.calls = 0
    this.triangles = 0
  }
  frame(frameMs: number, cpuSubmitMs: number, timestamp: number) {
    const frame = { frameMs, cpuSubmitMs, drawCalls: this.calls, renderedTriangles: this.triangles }
    this.recent.push(frame)
    if (this.recent.length > 600) this.recent.shift()
    if (this.recording) {
      this.recording.frames.push(frame)
      if (timestamp >= this.recording.end) {
        const recording = this.recording
        this.recording = null
        recording.resolve(frameSummary(recording.frames))
      }
    }
  }
  measure(durationMs: number) {
    if (this.recording) throw new Error('Measurement already running')
    if (!Number.isFinite(durationMs) || durationMs < 1000 || durationMs > 600000)
      throw new Error('Measurement must last 1–600 seconds')
    return new Promise<ReturnType<typeof frameSummary>>((resolve, reject) => {
      this.recording = { frames: [], end: performance.now() + durationMs, resolve, reject }
    })
  }
  interrupt(reason: string) {
    this.recent = []
    this.recording?.reject(new Error(`Measurement interrupted: ${reason}`))
    this.recording = null
  }
  snapshot() {
    return {
      ...frameSummary(this.recent),
      lastDrawCalls: this.recent.at(-1)?.drawCalls ?? null,
      lastRenderedTriangles: this.recent.at(-1)?.renderedTriangles ?? null,
    }
  }
  dispose() {
    this.interrupt('preview closed')
    for (const restore of this.restore) restore()
  }
}
