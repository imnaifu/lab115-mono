// Shared building blocks for the painterly toon look:
//   • a two-band light ramp with a soft terminator (lit / shade, no hard third band);
//   • a hand-painted brush texture, projected in world space, that breaks up flat colour;
//   • a rim light on edges that face away from the viewer, so silhouettes catch the sky;
// plus a material cache and small helpers that build primitive meshes with shadows on.

import * as THREE from 'three';

// NdotL is remapped to 0..1 before it samples the ramp, so 0.5 is the terminator.
// A narrow smooth step there reads as painted light; the shade value is low so that the
// sky's blue ambient, not the warm sun, colours the shadow side.
function makeRamp(): THREE.DataTexture {
  const size = 64;
  const values = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const x = i / (size - 1);
    const lit = THREE.MathUtils.smoothstep(x, 0.49, 0.58);
    values[i] = Math.round(255 * THREE.MathUtils.lerp(0.12, 1, lit));
  }
  const texture = new THREE.DataTexture(values, size, 1, THREE.RedFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export const RAMP = makeRamp();

/** Tileable grey texture of short, roughly parallel strokes — the "paint" on every surface. */
function makeBrushTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, size, size);
  const random = seededRandom(77);
  ctx.lineCap = 'round';
  for (let i = 0; i < 700; i++) {
    const x = random() * size;
    const y = random() * size;
    const angle = 0.35 + (random() - 0.5) * 0.7;
    const length = 8 + random() * 26;
    const shade = Math.round(128 + (random() - 0.5) * 120);
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.35)`;
    ctx.lineWidth = 3 + random() * 5;
    // Wrapped copies so the texture tiles without seams.
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx + Math.cos(angle) * length, y + dy + Math.sin(angle) * length);
        ctx.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

const paintUniforms = {
  brushMap: { value: makeBrushTexture() },
  rimColor: { value: new THREE.Color('#fff4dc') },
};

export interface PaintOptions {
  /** Brightened edges facing away from the camera. Off for ground and other big flat things. */
  rim?: boolean;
  /** Brush strokes per metre. Small props want ~1.5; the terrain wants big, soft patches. */
  brushScale?: number;
  /** How strongly the strokes modulate the colour (0 = flat colour). */
  brushStrength?: number;
}

/** Turn any MeshToonMaterial into the painted variant (in place). */
export function paint<T extends THREE.MeshToonMaterial>(material: T, options: PaintOptions = {}): T {
  const rim = options.rim ?? true;
  const brushScale = options.brushScale ?? 1.5;
  const brushStrength = options.brushStrength ?? 0.2;
  material.gradientMap = RAMP;
  material.defines = { ...material.defines, ...(rim ? { PAINT_RIM: '' } : {}) };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.brushMap = paintUniforms.brushMap;
    shader.uniforms.rimColor = paintUniforms.rimColor;
    shader.uniforms.brushScale = { value: brushScale };
    shader.uniforms.brushStrength = { value: brushStrength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPaintWorld;\nvarying vec3 vPaintNormal;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 paintWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          paintWorld = instanceMatrix * paintWorld;
        #endif
        vPaintWorld = (modelMatrix * paintWorld).xyz;
        vPaintNormal = inverseTransformDirection(transformedNormal, viewMatrix);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPaintWorld;
        varying vec3 vPaintNormal;
        uniform sampler2D brushMap;
        uniform vec3 rimColor;
        uniform float brushScale;
        uniform float brushStrength;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Triplanar: each axis-aligned projection weighted by how much the surface faces it.
        vec3 paintBlend = abs(normalize(vPaintNormal));
        paintBlend /= paintBlend.x + paintBlend.y + paintBlend.z;
        vec3 paintP = vPaintWorld * brushScale;
        float stroke = texture2D(brushMap, paintP.zy).r * paintBlend.x
                     + texture2D(brushMap, paintP.xz).r * paintBlend.y
                     + texture2D(brushMap, paintP.xy).r * paintBlend.z;
        diffuseColor.rgb *= 1.0 + (stroke - 0.5) * 2.0 * brushStrength;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `#ifdef PAINT_RIM
          float paintFacing = saturate(dot(normalize(normal), normalize(vViewPosition)));
          float paintRim = smoothstep(0.55, 0.85, 1.0 - paintFacing);
          // Up-facing surfaces (table tops, roofs) would glow at grazing angles; skip them.
          paintRim *= 1.0 - smoothstep(0.45, 0.9, normalize(vPaintNormal).y);
          outgoingLight += rimColor * mix(vec3(1.0), diffuseColor.rgb, 0.5) * paintRim * 0.32;
        #endif
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `paint-${rim ? 1 : 0}`;
  return material;
}

const materialCache = new Map<string, THREE.MeshToonMaterial>();

export interface ToonOptions extends PaintOptions {
  map?: THREE.Texture;
  emissive?: THREE.ColorRepresentation;
  side?: THREE.Side;
  vertexColors?: boolean;
}

export function toon(color: THREE.ColorRepresentation, options: ToonOptions = {}): THREE.MeshToonMaterial {
  const cacheable = !options.map && !options.emissive && !options.side && !options.vertexColors;
  const key = cacheable ? `${new THREE.Color(color).getHexString()}|${options.rim ?? true}|${options.brushScale ?? ''}|${options.brushStrength ?? ''}` : '';
  if (key) {
    const cached = materialCache.get(key);
    if (cached) return cached;
  }
  const material = new THREE.MeshToonMaterial({
    color,
    map: options.map ?? null,
    side: options.side ?? THREE.FrontSide,
    vertexColors: options.vertexColors ?? false,
  });
  if (options.emissive) material.emissive = new THREE.Color(options.emissive);
  paint(material, options);
  if (key) materialCache.set(key, material);
  return material;
}

/** Unlit material for things that glow (lantern flame). */
export function glow(color: THREE.ColorRepresentation): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color });
}

export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], options: { castShadow?: boolean; receiveShadow?: boolean } = {}): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material);
  result.castShadow = options.castShadow ?? true;
  result.receiveShadow = options.receiveShadow ?? true;
  return result;
}

export function box(width: number, height: number, depth: number, color: THREE.ColorRepresentation): THREE.Mesh {
  return mesh(new THREE.BoxGeometry(width, height, depth), toon(color));
}

export function cylinder(radiusTop: number, radiusBottom: number, height: number, color: THREE.ColorRepresentation, segments = 12): THREE.Mesh {
  return mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), toon(color));
}

export function sphere(radius: number, color: THREE.ColorRepresentation, widthSegments = 14, heightSegments = 10): THREE.Mesh {
  return mesh(new THREE.SphereGeometry(radius, widthSegments, heightSegments), toon(color));
}

export function capsule(radius: number, length: number, color: THREE.ColorRepresentation): THREE.Mesh {
  return mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), toon(color));
}

/** Lumpy blob (rocks): an icosahedron, optionally jittered, with smooth normals. */
export function blob(radius: number, color: THREE.ColorRepresentation, detail = 1, jitter = 0, random: () => number = Math.random): THREE.Mesh {
  const geometry = new THREE.IcosahedronGeometry(radius, detail);
  if (jitter > 0) {
    // Move shared vertices together so the surface stays closed after jittering.
    const position = geometry.attributes.position;
    const offsets = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      const key = `${position.getX(i).toFixed(3)},${position.getY(i).toFixed(3)},${position.getZ(i).toFixed(3)}`;
      let scale = offsets.get(key);
      if (scale === undefined) {
        scale = 1 + (random() * 2 - 1) * jitter;
        offsets.set(key, scale);
      }
      position.setXYZ(i, position.getX(i) * scale, position.getY(i) * scale, position.getZ(i) * scale);
    }
  }
  return mesh(smoothed(geometry), toon(color));
}

/** Merge coincident vertices and recompute normals, so faceted primitives shade smoothly. */
export function smoothed(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = geometry.attributes.position;
  const sums = new Map<string, THREE.Vector3>();
  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal;
  const keyOf = (i: number) => `${position.getX(i).toFixed(3)},${position.getY(i).toFixed(3)},${position.getZ(i).toFixed(3)}`;
  for (let i = 0; i < position.count; i++) {
    const key = keyOf(i);
    const sum = sums.get(key) ?? new THREE.Vector3();
    sum.x += normal.getX(i);
    sum.y += normal.getY(i);
    sum.z += normal.getZ(i);
    sums.set(key, sum);
  }
  for (let i = 0; i < position.count; i++) {
    const sum = sums.get(keyOf(i))!.clone().normalize();
    normal.setXYZ(i, sum.x, sum.y, sum.z);
  }
  return geometry;
}

export function at<T extends THREE.Object3D>(object: T, x: number, y: number, z: number): T {
  object.position.set(x, y, z);
  return object;
}

/**
 * Mark a group as a tappable vocabulary item. `anchorY` is where the floating word label
 * sits above the object's origin.
 */
export function tag<T extends THREE.Object3D>(object: T, wordId: string, anchorY: number): T {
  object.userData.wordId = wordId;
  object.userData.anchorY = anchorY;
  return object;
}

/** How much bigger than life small things are drawn: see `enlarge`. */
export const SMALL_THING = 1.8;

/**
 * Draw a small thing bigger than life. At true size a muffin or a pen is ten centimetres: a few
 * pixels next to the big-headed people, too small to see or tap. The scale goes on an inner
 * group, so tweens that set the object's own scale (popping in, bouncing, being held) still
 * work; the word label's height follows it (game.ts reads `propScale`). Base stays on y = 0.
 */
export function enlarge<T extends THREE.Object3D>(object: T, factor = SMALL_THING): T {
  const inner = new THREE.Group();
  inner.scale.setScalar(factor);
  for (const child of [...object.children]) inner.add(child);
  object.add(inner);
  object.userData.propScale = ((object.userData.propScale as number | undefined) ?? 1) * factor;
  return object;
}

/** Seeded random so the village looks the same on every visit. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A canvas texture with text, for the stall sign and price tags. */
export function textTexture(draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void, width: number, height: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
