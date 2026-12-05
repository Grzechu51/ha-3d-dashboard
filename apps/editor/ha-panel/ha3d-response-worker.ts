import {
  prepareResponseCache,
  type ResponseCacheRequest,
  responseCacheTransfers,
} from '../lib/ha3d/v2/response-cache'

self.onmessage = (event: MessageEvent<{ id: number; request: ResponseCacheRequest }>) => {
  const { id, request } = event.data
  try {
    const cache = prepareResponseCache(request)
    self.postMessage({ id, cache }, { transfer: responseCacheTransfers(cache) })
  } catch (cause) {
    self.postMessage({ id, error: cause instanceof Error ? cause.message : String(cause) })
  }
}
