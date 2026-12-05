import * as pc from 'playcanvas'

const vertex = `
attribute vec3 aPosition;
attribute float aWindowWeight;
uniform mat4 matrix_model;
uniform mat4 matrix_viewProjection;
varying vec3 vReceiver;
varying float vWindowWeight;

void main() {
    vec4 world = matrix_model * vec4(aPosition, 1.0);
    vReceiver = world.xyz;
    vWindowWeight = aWindowWeight;
    gl_Position = matrix_viewProjection * world;
}
`

const fragment = `
precision highp int;
uniform highp sampler2D uResponseData;
uniform highp sampler2D uResponseLamps;
uniform int uOccluderEnd;
uniform int uEmitterStart;
uniform int uSourceStart;
uniform int uSourceCount;
uniform vec3 uReceiverNormal;
uniform float uLampAlpha;
uniform vec4 uWindow;
varying vec3 vReceiver;
varying float vWindowWeight;

vec4 dataAt(highp sampler2D data, int index) {
    int width = textureSize(data, 0).x;
    return texelFetch(data, ivec2(index % width, index / width), 0);
}

bool intersectsBox(vec3 start, vec3 delta, vec3 lower, vec3 upper, vec2 interval) {
    for (int axis = 0; axis < 3; ++axis) {
        if (abs(delta[axis]) < 1e-8) {
            if (start[axis] < lower[axis] || start[axis] > upper[axis]) return false;
        } else {
            float a = (lower[axis] - start[axis]) / delta[axis];
            float b = (upper[axis] - start[axis]) / delta[axis];
            interval.x = max(interval.x, min(a, b));
            interval.y = min(interval.y, max(a, b));
            if (interval.x > interval.y) return false;
        }
    }
    return true;
}

bool intersectsTriangle(vec3 start, vec3 delta, int triangle, vec2 interval) {
    vec3 fromA = start - dataAt(uResponseData, triangle).xyz;
    vec3 ab = dataAt(uResponseData, triangle + 1).xyz;
    vec3 ac = dataAt(uResponseData, triangle + 2).xyz;
    vec3 across = cross(delta, ac);
    float det = dot(ab, across);
    if (abs(det) < 1e-9) return false;
    float u = dot(fromA, across) / det;
    if (u < -1e-6 || u > 1.000001) return false;
    vec3 q = cross(fromA, ab);
    float v = dot(delta, q) / det;
    if (v < -1e-6 || u + v > 1.000001) return false;
    float t = dot(ac, q) / det;
    return t >= interval.x && t <= interval.y;
}

bool blocked(vec3 start, vec3 delta, float distanceToLight) {
    if (distanceToLight < 0.02) return false;
    float endpoint = 0.005 / distanceToLight;
    vec2 interval = vec2(endpoint, 1.0 - endpoint);
    int node = 0;
    while (node < uOccluderEnd) {
        vec4 lower = dataAt(uResponseData, node);
        vec4 upper = dataAt(uResponseData, node + 1);
        int next = int(lower.w);
        if (intersectsBox(start, delta, lower.xyz, upper.xyz, interval)) {
            int count = int(upper.w);
            if (count == 0) {
                node += 2;
                continue;
            }
            for (int i = 0; i < count; ++i)
                if (intersectsTriangle(start, delta, node + 2 + 3 * i, interval)) return true;
        }
        node = next;
    }
    return false;
}

vec3 nearestEmitterPoint(int offset, int count) {
    vec3 a = dataAt(uResponseData, offset).xyz;
    vec3 nearest = a;
    float best = dot(a - vReceiver, a - vReceiver);
    for (int i = 1; i < count; ++i) {
        vec3 b = dataAt(uResponseData, offset + i).xyz;
        vec3 segment = b - a;
        float t = clamp(dot(vReceiver - a, segment) / max(1e-10, dot(segment, segment)), 0.0, 1.0);
        vec3 candidate = a + t * segment;
        vec3 delta = candidate - vReceiver;
        float squared = dot(delta, delta);
        if (squared < best) {
            best = squared;
            nearest = candidate;
        }
        a = b;
    }
    return nearest;
}

void main() {
    float energy = 0.0;
    vec3 rgb = vec3(0.0);
    for (int i = 0; i < uSourceCount; ++i) {
        int index = int(dataAt(uResponseData, uSourceStart + i).x);
        vec4 lamp = dataAt(uResponseLamps, index);
        if (lamp.a <= 0.0) continue;
        vec4 emitter = dataAt(uResponseData, uEmitterStart + index);
        vec3 origin = nearestEmitterPoint(int(emitter.x), int(emitter.y));
        vec3 towardsLight = origin - vReceiver;
        float squared = dot(towardsLight, towardsLight);
        float incidence = dot(towardsLight, uReceiverNormal);
        if (incidence <= 0.0 || squared >= emitter.z * emitter.z) continue;
        float distanceToLight = sqrt(squared);
        if (blocked(origin, -towardsLight, distanceToLight)) continue;
        float falloff = 1.0 - squared / (emitter.z * emitter.z);
        float contribution = lamp.a * emitter.w * falloff * falloff *
            min(1.0, incidence / distanceToLight) * 6.0 / (1.0 + squared);
        energy += contribution;
        rgb += contribution * lamp.rgb;
    }
    float lampAlpha = uLampAlpha * (1.0 - exp(-energy));
    float windowAlpha = uWindow.a * vWindowWeight * (1.0 - lampAlpha);
    float alpha = lampAlpha + windowAlpha;
    if (alpha <= 0.0) discard;
    vec3 lampColor = vec3(0.12) + 0.88 * rgb / max(energy, 1e-8);
    gl_FragColor = vec4((lampColor * lampAlpha + uWindow.rgb * windowAlpha) / alpha, alpha);
}
`

export function surfaceResponseMaterial() {
  const material = new pc.ShaderMaterial({
    uniqueName: 'HA3D surface light response',
    attributes: { aPosition: pc.SEMANTIC_POSITION, aWindowWeight: pc.SEMANTIC_TEXCOORD0 },
    vertexGLSL: vertex,
    fragmentGLSL: fragment,
  })
  material.blendType = pc.BLEND_NORMAL
  material.depthWrite = false
  material.cull = pc.CULLFACE_NONE
  return material
}

export function responseDataTexture(device: pc.GraphicsDevice, name: string, data: Float32Array) {
  const pixels = data.length / 4
  const width = Math.max(1, Math.min(pixels, 1024, device.maxTextureSize))
  const height = Math.max(1, Math.ceil(pixels / width))
  if (height > device.maxTextureSize || pixels >= 2 ** 24)
    throw new Error('Surface lighting data exceeds device texture limits')
  const padded = new Float32Array(width * height * 4)
  padded.set(data)
  return pc.Texture.createDataTexture2D(device, name, width, height, pc.PIXELFORMAT_RGBA32F, [
    padded,
  ])
}
