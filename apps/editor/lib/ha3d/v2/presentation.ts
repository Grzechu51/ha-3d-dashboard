import * as pc from 'playcanvas'
import type { SceneStyle } from './stylized'

const fragment = `
varying vec2 vUv0;
uniform sampler2D uColorBuffer;
uniform vec2 uPixel;
uniform vec4 uProjection;
uniform float uSoft;
uniform float uEnabled;

vec3 viewPosition(vec2 uv, float depth) {
    float scale = mix(depth, 1.0, uProjection.z);
    return vec3((uv * 2.0 - 1.0) * scale / uProjection.xy, -depth);
}
void main() {
    vec4 color = texture2D(uColorBuffer, vUv0);
    float depth = getLinearScreenDepth(vUv0);
    vec3 origin = viewPosition(vUv0, depth);
    float left = getLinearScreenDepth(vUv0 - vec2(uPixel.x, 0.0));
    float right = getLinearScreenDepth(vUv0 + vec2(uPixel.x, 0.0));
    float down = getLinearScreenDepth(vUv0 - vec2(0.0, uPixel.y));
    float up = getLinearScreenDepth(vUv0 + vec2(0.0, uPixel.y));
    vec3 dx = abs(right - depth) < abs(depth - left)
        ? viewPosition(vUv0 + vec2(uPixel.x, 0.0), right) - origin
        : origin - viewPosition(vUv0 - vec2(uPixel.x, 0.0), left);
    vec3 dy = abs(up - depth) < abs(depth - down)
        ? viewPosition(vUv0 + vec2(0.0, uPixel.y), up) - origin
        : origin - viewPosition(vUv0 - vec2(0.0, uPixel.y), down);
    vec3 normal = normalize(cross(dx, dy));
    if (dot(normal, -origin) < 0.0) normal = -normal;
    if (depth >= uProjection.w * 0.999 || uEnabled < 0.5) {
        gl_FragColor = color;
        return;
    }
    float radius = mix(0.28, 0.36, uSoft);
    float projectedRadius = radius * uProjection.y * 0.5 / mix(depth, 1.0, uProjection.z);
    projectedRadius = clamp(projectedRadius / uPixel.y, 2.0, 24.0);
    float occlusion = 0.0;
    for (int i = 0; i < 16; i++) {
        float angle = float(i) * 2.399963;
        float spread = sqrt((float(i) + 0.5) / 16.0);
        vec2 uv = vUv0 + vec2(cos(angle), sin(angle)) * projectedRadius * spread * uPixel;
        if (any(lessThan(uv, uPixel)) || any(greaterThan(uv, vec2(1.0) - uPixel))) continue;
        float sampleDepth = getLinearScreenDepth(uv);
        vec3 delta = viewPosition(uv, sampleDepth) - origin;
        float lengthDelta = length(delta);
        float facing = max(0.0, dot(normal, delta) / max(lengthDelta, 0.0001) - 0.12);
        occlusion += facing * (1.0 - smoothstep(0.08, radius, lengthDelta));
    }
    float shade = mix(0.15, 0.24, uSoft) * (1.0 - exp(-occlusion * 0.5));
    float edge = max(max(abs(left - depth), abs(right - depth)), max(abs(up - depth), abs(down - depth)));
    float ink = smoothstep(0.06, 0.2, edge) * mix(0.015, 0.025, uSoft);
    gl_FragColor = vec4(color.rgb * (1.0 - shade) * (1.0 - ink), color.a);
}`

export class PreviewPresentation extends pc.PostEffect {
  private shader: pc.Shader
  private pixel = new Float32Array(2)
  private projection = new Float32Array(4)
  style: SceneStyle = 'Soft'
  enabled = true

  constructor(
    device: pc.GraphicsDevice,
    private camera: pc.CameraComponent,
  ) {
    super(device)
    this.needsDepthBuffer = true
    this.shader = pc.createShaderFromCode(
      device,
      pc.PostEffect.quadVertexShader,
      `${pc.ShaderChunks.get(device, pc.SHADERLANGUAGE_GLSL).get('screenDepthPS')}\n${fragment}`,
      'V2 soft architectural presentation',
      { aPosition: pc.SEMANTIC_POSITION },
    )
  }

  override render(input: pc.RenderTarget, output: pc.RenderTarget | null, rect?: pc.Vec4) {
    this.pixel.set([1 / input.width, 1 / input.height])
    const matrix = this.camera.projectionMatrix.data
    this.projection.set([
      matrix[0]!,
      matrix[5]!,
      this.camera.projection === pc.PROJECTION_ORTHOGRAPHIC ? 1 : 0,
      this.camera.farClip,
    ])
    const scope = this.device.scope
    scope.resolve('uColorBuffer').setValue(input.colorBuffer)
    scope.resolve('uPixel').setValue(this.pixel)
    scope.resolve('uProjection').setValue(this.projection)
    scope.resolve('uSoft').setValue(this.style === 'Soft' ? 1 : 0)
    scope.resolve('uEnabled').setValue(this.enabled ? 1 : 0)
    this.drawQuad(output, this.shader, rect)
  }

  dispose() {
    this.shader.destroy()
  }
}
