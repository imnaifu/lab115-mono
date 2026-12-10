// Rendering pipeline for the painted look:
//   1. the scene is drawn into an off-screen HDR target that keeps its depth texture;
//   2. (high quality) the brightest parts are blurred at quarter size for a soft glow;
//   3. a full-screen pass copies it to the canvas with thin outlines on the near side of
//      depth edges (a darker shade of the object's own colour, fading out with distance),
//      the glow, and a gentle colour grade, writing the depth back out;
//   4. the grass is drawn last, straight onto the canvas, tested against that depth —
//      so it is hidden correctly behind props but gets no outlines.

import * as THREE from 'three';

export type Quality = 'high' | 'low';

export function detectQuality(): Quality {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const fewCores = (navigator.hardwareConcurrency ?? 8) <= 4;
  return coarse || small || fewCores ? 'low' : 'high';
}

const fullscreenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Downsample to quarter size and keep only what is brighter than the threshold (soft knee).
const brightFragment = /* glsl */ `
uniform sampler2D tColor;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  vec3 color = (texture2D(tColor, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tColor, vUv + texel * vec2(1.0, -1.0)).rgb
              + texture2D(tColor, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tColor, vUv + texel * vec2(1.0, 1.0)).rgb) * 0.25;
  float brightness = max(color.r, max(color.g, color.b));
  float knee = 0.25;
  float soft = clamp(brightness - 0.85 + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float keep = max(soft, brightness - 0.85) / max(brightness, 1e-4);
  gl_FragColor = vec4(color * keep, 1.0);
}`;

const blurFragment = /* glsl */ `
uniform sampler2D tInput;
uniform vec2 direction;
varying vec2 vUv;
void main() {
  vec3 sum = texture2D(tInput, vUv).rgb * 0.227;
  sum += (texture2D(tInput, vUv + direction * 1.385).rgb + texture2D(tInput, vUv - direction * 1.385).rgb) * 0.316;
  sum += (texture2D(tInput, vUv + direction * 3.231).rgb + texture2D(tInput, vUv - direction * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(sum, 1.0);
}`;

const compositeFragment = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform float bloomStrength;
uniform vec2 texel;
uniform float cameraNear;
uniform float cameraFar;
uniform float thickness;
varying vec2 vUv;

// Inverse view depth is affine across any flat surface in screen space, so its
// Laplacian is ~0 on floors and walls and spikes only at silhouettes and creases.
float invDepth(vec2 uv) {
  float z = texture2D(tDepth, uv).x;
  float viewDepth = cameraNear * cameraFar / (cameraFar - z * (cameraFar - cameraNear));
  return 1.0 / viewDepth;
}

void main() {
  vec4 base = texture2D(tColor, vUv);
  float rawDepth = texture2D(tDepth, vUv).x;
  vec2 offset = texel * thickness;
  float center = invDepth(vUv);
  float around = invDepth(vUv + vec2(offset.x, 0.0)) + invDepth(vUv - vec2(offset.x, 0.0))
               + invDepth(vUv + vec2(0.0, offset.y)) + invDepth(vUv - vec2(0.0, offset.y));
  // Positive only on the nearer side of an edge, so lines land on the object itself.
  float nearness = (center - around * 0.25) / center;
  float edge = smoothstep(0.04, 0.12, nearness);
  float viewDepth = 1.0 / center;
  edge *= 1.0 - smoothstep(14.0, 38.0, viewDepth);

  vec3 color = base.rgb;
  // The line is the object's own colour, darker and a little more saturated — an ink wash,
  // not a black marker.
  vec3 ink = color * color * 0.9;
  color = mix(color, ink, edge * 0.75);

  color += texture2D(tBloom, vUv).rgb * bloomStrength;

  // Grade: slightly muted colour, cool lift in the shadows, warm highlights.
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(luma), color, 0.9);
  color += vec3(-0.004, 0.004, 0.018) * (1.0 - smoothstep(0.0, 0.5, luma));
  color *= mix(vec3(1.0), vec3(1.03, 1.01, 0.97), smoothstep(0.4, 1.0, luma));
  float vignette = smoothstep(0.95, 0.35, length(vUv - 0.5));
  color *= mix(0.9, 1.0, vignette);

  gl_FragColor = vec4(color, 1.0);
  gl_FragDepth = rawDepth;
  #include <colorspace_fragment>
}`;

export class ToonRenderer {
  readonly renderer: THREE.WebGLRenderer;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly bloomA: THREE.WebGLRenderTarget;
  private readonly bloomB: THREE.WebGLRenderTarget;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh;
  private readonly brightMaterial: THREE.ShaderMaterial;
  private readonly blurMaterial: THREE.ShaderMaterial;
  private readonly compositeMaterial: THREE.ShaderMaterial;
  private readonly bloom: boolean;
  private pixelRatio = 1;

  constructor(canvas: HTMLCanvasElement, readonly quality: Quality) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap was removed in r18x; PCF plus light.shadow.radius gives soft edges.
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Phones skip the glow: three extra passes for a subtle effect.
    this.bloom = quality === 'high';

    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: quality === 'high' ? 4 : 2,
      depthTexture: new THREE.DepthTexture(1, 1),
    });
    const bloomOptions = { type: THREE.HalfFloatType, depthBuffer: false };
    this.bloomA = new THREE.WebGLRenderTarget(1, 1, bloomOptions);
    this.bloomB = new THREE.WebGLRenderTarget(1, 1, bloomOptions);

    const passOptions = { vertexShader: fullscreenVertex, depthTest: false, depthWrite: false };
    this.brightMaterial = new THREE.ShaderMaterial({
      ...passOptions,
      fragmentShader: brightFragment,
      uniforms: { tColor: { value: this.target.texture }, texel: { value: new THREE.Vector2() } },
    });
    this.blurMaterial = new THREE.ShaderMaterial({
      ...passOptions,
      fragmentShader: blurFragment,
      uniforms: { tInput: { value: null }, direction: { value: new THREE.Vector2() } },
    });
    this.compositeMaterial = new THREE.ShaderMaterial({
      vertexShader: fullscreenVertex,
      fragmentShader: compositeFragment,
      uniforms: {
        tColor: { value: this.target.texture },
        tDepth: { value: this.target.depthTexture },
        tBloom: { value: this.bloomA.texture },
        bloomStrength: { value: this.bloom ? 0.3 : 0 },
        texel: { value: new THREE.Vector2() },
        cameraNear: { value: 0.1 },
        cameraFar: { value: 1000 },
        thickness: { value: 1 },
      },
      depthTest: true,
      depthWrite: true,
      depthFunc: THREE.AlwaysDepth,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compositeMaterial);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** How much glow bright things get (0.3 by default; none on phones). A scene that is bright
   *  all over, like the home page's sunny platform, wants less or the glow washes everything. */
  setBloomStrength(strength: number): void {
    this.compositeMaterial.uniforms.bloomStrength.value = this.bloom ? strength : 0;
  }

  setSize(width: number, height: number): void {
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.5);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    const drawWidth = Math.floor(width * this.pixelRatio);
    const drawHeight = Math.floor(height * this.pixelRatio);
    this.target.setSize(drawWidth, drawHeight);
    const bloomWidth = Math.max(1, Math.floor(drawWidth / 4));
    const bloomHeight = Math.max(1, Math.floor(drawHeight / 4));
    this.bloomA.setSize(bloomWidth, bloomHeight);
    this.bloomB.setSize(bloomWidth, bloomHeight);
    this.brightMaterial.uniforms.texel.value.set(1 / drawWidth, 1 / drawHeight);
    this.compositeMaterial.uniforms.texel.value.set(1 / drawWidth, 1 / drawHeight);
    // A fine line: about one CSS pixel whatever the screen density.
    this.compositeMaterial.uniforms.thickness.value = Math.max(1, this.pixelRatio * 0.8);
  }

  private pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  render(scene: THREE.Scene, overlay: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const uniforms = this.compositeMaterial.uniforms;
    uniforms.cameraNear.value = camera.near;
    uniforms.cameraFar.value = camera.far;

    this.renderer.setRenderTarget(this.target);
    this.renderer.render(scene, camera);

    if (this.bloom) {
      this.pass(this.brightMaterial, this.bloomA);
      const blur = this.blurMaterial.uniforms;
      blur.tInput.value = this.bloomA.texture;
      blur.direction.value.set(1.4 / this.bloomA.width, 0);
      this.pass(this.blurMaterial, this.bloomB);
      blur.tInput.value = this.bloomB.texture;
      blur.direction.value.set(0, 1.4 / this.bloomA.height);
      this.pass(this.blurMaterial, this.bloomA);
    }

    this.pass(this.compositeMaterial, null);

    this.renderer.autoClear = false;
    this.renderer.render(overlay, camera);
    this.renderer.autoClear = true;
  }
}
