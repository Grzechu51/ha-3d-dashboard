export async function inspectIconDelivery(root: ShadowRoot, fetcher: typeof fetch = fetch) {
  const images = Array.from(root.querySelectorAll<HTMLImageElement>('img')).filter((image) => {
    const url = new URL(image.currentSrc || image.src, window.location.href)
    return url.origin === window.location.origin && url.pathname.includes('/icons/')
  })
  const unique = [
    ...new Map(images.map((image) => [image.currentSrc || image.src, image])).values(),
  ]
  return Promise.all(
    unique.map(async (image) => {
      const url = image.currentSrc || image.src
      const path = new URL(url, window.location.href).pathname
      try {
        const response = await fetcher(url, { cache: 'no-store', credentials: 'same-origin' })
        const bytes = new Uint8Array(await response.arrayBuffer())
        const prefix = new TextDecoder().decode(bytes.slice(0, 64)).trimStart()
        const signature = (start: number, value: string) =>
          [...value].every((char, index) => bytes[start + index] === char.charCodeAt(0))
        const webp = signature(0, 'RIFF') && signature(8, 'WEBP')
        const png = bytes[0] === 137 && signature(1, 'PNG\r\n\u001a\n')
        const svg = /^(?:<\?xml[^>]*>\s*)?<svg[\s>]/.test(prefix)
        await image.decode().catch(() => {})
        return {
          path,
          status: response.status,
          contentType: response.headers.get('content-type'),
          bytes: bytes.length,
          imagePayload: webp || png || svg,
          decoded: image.naturalWidth > 0 && image.naturalHeight > 0,
          width: image.naturalWidth,
          height: image.naturalHeight,
        }
      } catch {
        return { path, error: 'Request or decode failed', decoded: false }
      }
    }),
  )
}
