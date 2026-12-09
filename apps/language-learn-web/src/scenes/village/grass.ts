// Instanced grass blades that sway in the wind and part around the player. Drawn in the
// renderer's overlay pass (see renderer.ts), so they are depth-tested against the scene but
// never outlined.

import * as THREE from 'three';
import { onFrame } from '../../world/anim';
import { terrainHeight, terrainNormal, VILLAGE_CENTER } from './terrain';
import { seededRandom } from '../../world/toon';
import type { Quality } from '../../world/renderer';

const vertexShader = /* glsl */ `
uniform float time;
uniform vec3 pusher;
varying float vHeight;
varying float vGust;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vHeight = uv.y;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  // A slow travelling wave plus a quicker flutter: gusts visibly roll across the field.
  float wave = sin(time * 1.1 - world.x * 0.18 - world.z * 0.1);
  float gust = wave * 0.65 + sin(time * 2.3 + world.x * 0.7 + world.z * 0.45) * 0.35;
  vGust = wave;
  float bend = vHeight * vHeight;
  world.x += (gust * 0.16 + 0.06) * bend;
  world.z += gust * 0.06 * bend;
  // Blades near the player lean away from them and flatten a little.
  vec2 away = world.xz - pusher.xz;
  float near = 1.0 - smoothstep(0.25, 0.8, length(away));
  world.xz += normalize(away + 1e-4) * near * 0.35 * bend;
  world.y -= near * 0.18 * bend;
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const fragmentShader = /* glsl */ `
uniform vec3 baseColor;
uniform vec3 tipColor;
uniform vec3 tipColorAlt;
uniform vec3 sheenColor;
varying float vHeight;
varying float vGust;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
void main() {
  // Patchy tip colour, constant per ~2 m cell, like sunlit tufts.
  // ("patch" would be a nicer name but is a reserved word in GLSL ES 3.)
  float tuft = fract(sin(dot(floor(vWorld.xz * 0.5), vec2(12.9898, 78.233))) * 43758.5453);
  vec3 tip = mix(tipColor, tipColorAlt, tuft);
  vec3 color = mix(baseColor, tip, smoothstep(0.0, 1.0, vHeight));
  // Bent-over blades catch the light: the crest of each wind wave shimmers.
  color = mix(color, sheenColor, smoothstep(0.35, 1.0, vGust) * vHeight * 0.45);
  gl_FragColor = vec4(color, 1.0);
  #include <fog_fragment>
  #include <colorspace_fragment>
}`;

/** A tapered blade: 2 quads and a tip, 0..1 tall, uv.y = height fraction. */
function bladeGeometry(): THREE.BufferGeometry {
  const width = 0.038;
  const positions = [
    -width, 0, 0, width, 0, 0,
    -width * 0.75, 0.5, 0.02, width * 0.75, 0.5, 0.02,
    0, 1, 0.06,
  ];
  const uvs = [0, 0, 1, 0, 0, 0.5, 1, 0.5, 0.5, 1];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  return geometry;
}

export interface GrassOptions {
  radius: number;
  /** Return true where no grass should grow (path, stall, house…). */
  isBlocked: (x: number, z: number) => boolean;
}

export interface Grass {
  mesh: THREE.InstancedMesh;
  /** Where the player stands, so blades bend away. */
  setPusher(point: THREE.Vector3): void;
}

export function buildGrass(quality: Quality, options: GrassOptions): Grass {
  const pusher = new THREE.Vector3(0, -100, 0);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        time: { value: 0 },
        pusher: { value: pusher },
        baseColor: { value: new THREE.Color('#4d7a3a') },
        tipColor: { value: new THREE.Color('#a6c062') },
        tipColorAlt: { value: new THREE.Color('#c2c86c') },
        sheenColor: { value: new THREE.Color('#e3e7a8') },
      },
    ]),
    side: THREE.DoubleSide,
    fog: true,
  });
  // UniformsUtils.merge clones values; point back at the live vector.
  material.uniforms.pusher.value = pusher;

  const target = quality === 'high' ? 80000 : 36000;
  const grass = new THREE.InstancedMesh(bladeGeometry(), material, target);
  grass.frustumCulled = false;
  grass.userData.noPick = true;

  const random = seededRandom(1234);
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const slope = new THREE.Vector3();
  let placed = 0;
  let attempts = 0;

  // Grow in clumps: pick a clump centre, then scatter blades around it.
  while (placed < target && attempts < target * 4) {
    attempts++;
    const angle = random() * Math.PI * 2;
    // sqrt for an even spread over the disc, not bunched at the centre.
    const distance = Math.sqrt(random()) * options.radius;
    const cx = VILLAGE_CENTER.x + Math.cos(angle) * distance;
    const cz = VILLAGE_CENTER.y + Math.sin(angle) * distance;
    const clumpSize = 6 + Math.floor(random() * 10);
    for (let i = 0; i < clumpSize && placed < target; i++) {
      const x = cx + (random() - 0.5) * 0.9;
      const z = cz + (random() - 0.5) * 0.9;
      if (options.isBlocked(x, z)) continue;
      // No grass on cliff faces.
      if (terrainNormal(x, z, slope).y < 0.8) continue;
      // Shorter grass towards the edge of the disc so it fades into the painted ground.
      const edge = 1 - Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.y) / options.radius;
      const height = (0.22 + random() * 0.26) * (0.4 + 0.6 * Math.min(1, Math.max(0, edge) * 3));
      position.set(x, terrainHeight(x, z) - 0.02, z);
      rotation.setFromAxisAngle(up, random() * Math.PI);
      scale.set(0.8 + random() * 0.6, height, 1);
      matrix.compose(position, rotation, scale);
      grass.setMatrixAt(placed, matrix);
      placed++;
    }
  }
  grass.count = placed;
  grass.instanceMatrix.needsUpdate = true;

  onFrame((time) => {
    material.uniforms.time.value = time;
  });
  return {
    mesh: grass,
    setPusher: (point) => pusher.copy(point),
  };
}
