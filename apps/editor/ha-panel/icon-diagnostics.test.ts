import { expect, test } from 'bun:test'
import { inspectIconDelivery } from './icon-diagnostics'

test('icon diagnostics separate HTTP, image payload and actual decode without exposing URL queries', async () => {
  const original = globalThis.window
  globalThis.window = {
    location: { href: 'https://ha.test/', origin: 'https://ha.test' },
  } as Window & typeof globalThis
  const images = ['ok', 'html', 'denied', 'missing'].map((name) => ({
    src: `https://ha.test/ha3d_static/icons/${name}.webp?secret=private`,
    currentSrc: '',
    decode: async () => {
      if (name !== 'ok') throw Error('decode')
    },
    naturalWidth: name === 'ok' ? 500 : 0,
    naturalHeight: name === 'ok' ? 500 : 0,
  }))
  const root = { querySelectorAll: () => [...images, images[0]] } as unknown as ShadowRoot
  const webp = new Uint8Array([82, 73, 70, 70, 255, 128, 1, 0, 87, 69, 66, 80])
  const requests: unknown[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    requests.push(init)
    const status = url.includes('denied') ? 403 : url.includes('missing') ? 404 : 200
    return new Response(url.includes('/ok.') ? webp : '<html>Login</html>', {
      status,
      headers: { 'content-type': url.includes('/ok.') ? 'image/webp' : 'text/html' },
    })
  }) as typeof fetch
  try {
    const rows = await inspectIconDelivery(root, fetcher)
    expect(rows).toHaveLength(4)
    expect(rows[0]).toMatchObject({
      status: 200,
      imagePayload: true,
      decoded: true,
      contentType: 'image/webp',
    })
    expect(rows[1]).toMatchObject({ status: 200, imagePayload: false, decoded: false })
    expect(rows[2]).toMatchObject({ status: 403, imagePayload: false, decoded: false })
    expect(rows[3]).toMatchObject({ status: 404, imagePayload: false, decoded: false })
    expect(JSON.stringify(rows)).not.toContain('secret')
    expect(
      requests.every(
        (init) =>
          JSON.stringify(init) ===
          JSON.stringify({ cache: 'no-store', credentials: 'same-origin' }),
      ),
    ).toBe(true)
  } finally {
    if (original === undefined) Reflect.deleteProperty(globalThis, 'window')
    else globalThis.window = original
  }
})
