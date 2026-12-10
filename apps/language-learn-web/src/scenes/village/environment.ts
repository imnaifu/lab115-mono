// Sky, sunlight, aerial-perspective haze, the land, the dirt path and drifting clouds.

import * as THREE from 'three';
import { onFrame } from '../../world/anim';
import { buildRidges, buildTerrain, PATH_HALF_WIDTH, pathZ, terrainHeight } from './terrain';
import { mesh, paint, seededRandom, tag, toon } from '../../world/toon';
import type { Quality } from '../../world/renderer';

export { PATH_HALF_WIDTH, pathZ };

export const SKY_TOP = new THREE.Color('#5d97d6');
// The haze colour: distant land fades into exactly this, and so does the sky at the horizon.
export const HAZE = new THREE.Color('#cfe0e8');
const SUN_HAZE = new THREE.Color('#f6e7c8');
// Low from the left and slightly in front of the stall: faces toward the usual camera stay
// lit, while the long side light models every shape.
export const SUN_DIRECTION = new THREE.Vector3(-0.72, 0.52, 0.18).normalize();

// ── Aerial perspective ────────────────────────────────────────────────
// three's built-in fog only looks at distance. Replacing its shader chunks gives every
// material (and the grass) height-aware haze that warms toward the sun, which is most of
// what makes a landscape read as big and airy.

const glslVector = (vector: THREE.Vector3) => `vec3(${vector.x.toFixed(4)}, ${vector.y.toFixed(4)}, ${vector.z.toFixed(4)})`;
const glslColor = (color: THREE.Color) => `vec3(${color.r.toFixed(4)}, ${color.g.toFixed(4)}, ${color.b.toFixed(4)})`;

THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogWorld;
#endif`;

THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  // World position from the view-space one: undo the view rotation, then the translation.
  vFogWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
#endif`;

THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;

THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float hazeDensity = fogDensity;
  #else
    float hazeDensity = 1.0 / max(fogFar, 1.0);
  #endif
  vec3 hazeRay = vFogWorld - cameraPosition;
  float hazeDistance = length(hazeRay);
  // Thicker low down: valleys haze over while peaks stay readable.
  float hazeHeight = max(0.0, 0.5 * (vFogWorld.y + cameraPosition.y));
  float hazeAmount = 1.0 - exp(-max(hazeDistance - 12.0, 0.0) * hazeDensity * mix(1.0, 0.4, smoothstep(0.0, 80.0, hazeHeight)));
  float hazeSun = pow(max(dot(hazeRay / max(hazeDistance, 0.001), ${glslVector(SUN_DIRECTION)}), 0.0), 6.0);
  vec3 hazeColor = mix(fogColor, ${glslColor(SUN_HAZE)}, hazeSun * 0.5);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, hazeAmount);
#endif`;

// ── Sky ───────────────────────────────────────────────────────────────

const skyVertex = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // Pin the dome just inside the far plane so it never hides anything.
  gl_Position = clip.xyww;
  gl_Position.z = gl_Position.w * 0.99999;
}`;

const skyFragment = /* glsl */ `
uniform vec3 topColor;
uniform vec3 horizonColor;
uniform vec3 sunHaze;
uniform vec3 sunDirection;
uniform float time;
varying vec3 vDirection;

float skyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float skyNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float skyFbm(vec2 p) {
  float sum = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += amplitude * skyNoise(p);
    p = p * 2.03 + vec2(17.0, 9.0);
    amplitude *= 0.5;
  }
  return sum;
}

void main() {
  vec3 direction = normalize(vDirection);
  float height = direction.y;
  vec3 color = mix(horizonColor, topColor, pow(smoothstep(-0.02, 0.42, height), 0.55));
  float sun = max(dot(direction, sunDirection), 0.0);
  // Warm haze around the sun near the horizon, a wide glow, and a small bright disc.
  color = mix(color, sunHaze, pow(sun, 8.0) * 0.4 * (1.0 - smoothstep(0.0, 0.4, height)));
  color += vec3(1.0, 0.92, 0.75) * (pow(sun, 32.0) * 0.4 + smoothstep(0.9994, 0.9997, sun) * 2.5);

  // Thin painted streaks of high cloud: noise on a plane above, stretched along the wind.
  if (height > 0.02) {
    vec2 plane = direction.xz / (height + 0.08);
    vec2 cloudUv = plane * vec2(0.55, 1.6) + vec2(time * 0.006, 0.0);
    float wisps = smoothstep(0.52, 0.8, skyFbm(cloudUv * 1.4));
    wisps *= smoothstep(0.02, 0.25, height);
    color = mix(color, vec3(1.0, 0.99, 0.97), wisps * 0.55);
  }
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}`;

// Also the sky over the home page's station (src/lobby).
export function buildSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    vertexShader: skyVertex,
    fragmentShader: skyFragment,
    uniforms: {
      topColor: { value: SKY_TOP },
      horizonColor: { value: HAZE },
      sunHaze: { value: SUN_HAZE },
      sunDirection: { value: SUN_DIRECTION },
      time: { value: 0 },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), material);
  sky.userData.noPick = true;
  sky.frustumCulled = false;
  // Drawn first and pinned to the far plane, so its size doesn't matter; it follows the
  // camera so the horizon never shifts.
  sky.renderOrder = -1;
  sky.onBeforeRender = (_renderer, _scene, camera) => sky.position.copy(camera.position);
  onFrame((time) => (material.uniforms.time.value = time));
  return sky;
}

// ── Path ──────────────────────────────────────────────────────────────

/** A ribbon following pathZ and the terrain, plus a patch of packed earth under the stall. */
function buildPath(): THREE.Object3D {
  const group = new THREE.Group();
  const positions: number[] = [];
  const indices: number[] = [];
  const startX = -70;
  const endX = 70;
  const steps = 280;
  for (let i = 0; i <= steps; i++) {
    const x = startX + ((endX - startX) * i) / steps;
    const z = pathZ(x);
    // Offset perpendicular to the curve so the width stays constant on bends.
    const slope = (pathZ(x + 0.01) - z) / 0.01;
    const length = Math.hypot(1, slope);
    const nx = -slope / length;
    const nz = 1 / length;
    const wobble = 1 + 0.12 * Math.sin(x * 0.9) + 0.06 * Math.sin(x * 2.3);
    const half = PATH_HALF_WIDTH * wobble;
    const leftX = x - nx * half;
    const leftZ = z - nz * half;
    const rightX = x + nx * half;
    const rightZ = z + nz * half;
    positions.push(leftX, terrainHeight(leftX, leftZ) + 0.04, leftZ, rightX, terrainHeight(rightX, rightZ) + 0.04, rightZ);
    if (i < steps) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = toon('#cdb68e', { rim: false, brushScale: 0.8, brushStrength: 0.22, side: THREE.DoubleSide });
  material.polygonOffset = true;
  material.polygonOffsetFactor = -2;
  material.polygonOffsetUnits = -2;
  const ribbon = mesh(geometry, material, { castShadow: false });
  group.add(tag(ribbon, 'path', 0.2));

  const earth = mesh(new THREE.CircleGeometry(2.5, 28), toon('#c6aa7e', { rim: false, brushScale: 0.8, brushStrength: 0.22 }), { castShadow: false });
  earth.rotation.x = -Math.PI / 2;
  earth.scale.set(1.15, 0.7, 1);
  earth.position.set(0, 0.02, 0.1);
  group.add(tag(earth, 'path', 0.2));
  return group;
}

// ── Clouds ────────────────────────────────────────────────────────────

/**
 * Puffy clouds: smooth spheres whose normals point away from the cloud's centre, so the
 * whole cluster shades as one soft volume (lit top, blue-grey belly) instead of as balls.
 */
export function buildClouds(): THREE.Object3D {
  const group = new THREE.Group();
  const random = seededRandom(9);
  const material = paint(new THREE.MeshToonMaterial({ color: '#ffffff', fog: false }), { rim: true, brushScale: 0.08, brushStrength: 0.08 });
  const clouds: { object: THREE.Object3D; radius: number; angle: number; speed: number }[] = [];
  for (let i = 0; i < 9; i++) {
    const cloud = new THREE.Group();
    const puffs = 5 + Math.floor(random() * 4);
    const width = puffs * 3.2;
    for (let p = 0; p < puffs; p++) {
      const radius = 3 + random() * 3.4 - Math.abs(p - puffs / 2) * 0.35;
      const geometry = new THREE.SphereGeometry(radius, 18, 12);
      const center = new THREE.Vector3((p / (puffs - 1) - 0.5) * width, random() * 2.2, random() * 3 - 1.5);
      bendNormalsAway(geometry, center, new THREE.Vector3(0, -2, 0), 0.75);
      const puff = mesh(geometry, material, { castShadow: false, receiveShadow: false });
      puff.position.copy(center);
      puff.scale.y = 0.72;
      cloud.add(puff);
    }
    const entry = { object: cloud, radius: 120 + random() * 160, angle: random() * Math.PI * 2, speed: 0.003 + random() * 0.003 };
    cloud.position.y = 70 + random() * 40;
    clouds.push(entry);
    group.add(tag(cloud, 'cloud', 8));
  }
  onFrame((_, delta) => {
    for (const cloud of clouds) {
      cloud.angle += cloud.speed * delta;
      cloud.object.position.x = Math.cos(cloud.angle) * cloud.radius;
      cloud.object.position.z = Math.sin(cloud.angle) * cloud.radius - 40;
      cloud.object.rotation.y = -cloud.angle;
    }
  });
  return group;
}

/**
 * Replace a puff's normals with the direction from a shared centre (blended with its own),
 * so overlapping puffs shade like one volume. `puffPosition` and `sharedCenter` are both in
 * the puffs' parent space.
 */
export function bendNormalsAway(geometry: THREE.BufferGeometry, puffPosition: THREE.Vector3, sharedCenter: THREE.Vector3, amount: number): void {
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const own = new THREE.Vector3();
  const away = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    away.set(position.getX(i), position.getY(i), position.getZ(i)).add(puffPosition).sub(sharedCenter).normalize();
    own.set(normal.getX(i), normal.getY(i), normal.getZ(i));
    own.lerp(away, amount).normalize();
    normal.setXYZ(i, own.x, own.y, own.z);
  }
}

// ── Lights ────────────────────────────────────────────────────────────

export interface Environment {
  /** Re-centre the sun's shadow box on a point (the player), so shadows follow them. */
  followShadow(point: THREE.Vector3): void;
}

export function buildEnvironment(scene: THREE.Scene, quality: Quality, grassRadius: number): Environment {
  scene.fog = new THREE.FogExp2(HAZE, 0.0033);
  scene.background = HAZE;

  // Blue sky fill from above, green bounce from below: this is what colours the shade.
  const hemisphere = new THREE.HemisphereLight('#b3cdee', '#8c9a64', 1.12);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight('#ffe2b8', 2.55);
  sun.castShadow = true;
  const mapSize = quality === 'high' ? 2048 : 1024;
  sun.shadow.mapSize.set(mapSize, mapSize);
  const extent = 18;
  Object.assign(sun.shadow.camera, { left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 90 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  scene.add(sun);
  scene.add(sun.target);

  scene.add(buildSky());
  scene.add(buildTerrain(quality, grassRadius));
  scene.add(buildRidges());
  scene.add(buildPath());
  scene.add(buildClouds());

  // Shadow texels are snapped to a grid so shadows don't shimmer while the box moves.
  const texel = (extent * 2) / mapSize;
  const centre = new THREE.Vector3();
  const followShadow = (point: THREE.Vector3) => {
    centre.set(Math.round(point.x / texel) * texel, 0, Math.round(point.z / texel) * texel);
    sun.target.position.copy(centre);
    sun.position.copy(centre).addScaledVector(SUN_DIRECTION, 40);
  };
  followShadow(new THREE.Vector3());
  return { followShadow };
}

