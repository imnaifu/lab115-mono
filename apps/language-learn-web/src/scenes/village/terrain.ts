// The land: a flat village green that rolls out into grassy hills, a few table-top cliffs
// in the middle distance, and rings of far ridges that fade into the haze.
//
// terrainHeight() is the single source of truth for "where is the ground": the terrain
// mesh, the path ribbon, grass blades, trees and the player all sample it.

import * as THREE from 'three';
import { mesh, seededRandom, tag, toon } from '../../world/toon';
import type { Quality } from '../../world/renderer';

/** Centre of the flat village green; the walkable area is measured from here. */
export const VILLAGE_CENTER = new THREE.Vector2(0, -1);
export const FLAT_RADIUS = 13;
/** How far from the village centre the player may wander. */
export const WALK_RADIUS = 24;

// ── Noise ──────────────────────────────────────────────────────────────

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Smooth value noise in 0..1. */
export function valueNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * valueNoise(x * frequency, y * frequency);
    frequency *= 2.03;
    amplitude *= 0.5;
  }
  return sum / (1 - 0.5 ** octaves);
}

// The path's centre line as z = f(x); shared with grass and terrain so the path runs along
// a gentle valley instead of climbing over hills.
export function pathZ(x: number): number {
  return 2.7 + 0.0045 * x * x + 0.35 * Math.sin(x * 0.22);
}
export const PATH_HALF_WIDTH = 1.15;

// Table-top cliffs: steep sides, flat tops. Placed behind the village and to the sides,
// never across the view down the path.
const MESAS = [
  { x: -112, z: -128, radius: 26, height: 28 },
  { x: 138, z: -96, radius: 20, height: 22 },
  { x: -168, z: 36, radius: 22, height: 26 },
  { x: 52, z: -205, radius: 30, height: 36 },
];

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function terrainHeight(x: number, z: number): number {
  const distance = Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.y);
  const open = smoothstep(FLAT_RADIUS, FLAT_RADIUS + 16, distance);
  if (open <= 0) return 0;
  // Hills grow taller the further out they are, so the horizon is a rising skyline.
  const amplitude = 2.2 + Math.max(0, distance - 20) * 0.09;
  let height = (fbm(x * 0.018, z * 0.018) - 0.38) * amplitude * 2;
  height += Math.max(0, distance - 150) * 0.12;
  // Keep the path's corridor low and gentle.
  const fromPath = Math.abs(z - pathZ(x));
  height *= 0.25 + 0.75 * smoothstep(2, 14, fromPath);
  for (const mesa of MESAS) {
    const ragged = mesa.radius + (fbm(x * 0.09, z * 0.09, 2) - 0.5) * 12;
    const fromMesa = Math.hypot(x - mesa.x, z - mesa.z);
    height += mesa.height * smoothstep(ragged + 5, ragged - 1, fromMesa);
  }
  return Math.max(0, height) * open;
}

export function terrainNormal(x: number, z: number, target = new THREE.Vector3()): THREE.Vector3 {
  const step = 0.6;
  const dx = terrainHeight(x + step, z) - terrainHeight(x - step, z);
  const dz = terrainHeight(x, z + step) - terrainHeight(x, z - step);
  return target.set(-dx, step * 2, -dz).normalize();
}

/** Inside the area the player can walk on (and grass grows densely). */
export function isWalkable(x: number, z: number): boolean {
  return Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.y) <= WALK_RADIUS;
}

// ── Terrain mesh ──────────────────────────────────────────────────────

const GRASS_LIGHT = new THREE.Color('#8fae58');
const GRASS_MID = new THREE.Color('#6c9446');
const GRASS_DRY = new THREE.Color('#b1aa68');
// Under the blades the ground is dark, so gaps between them read as shade, not bald spots.
const GRASS_UNDER = new THREE.Color('#5a8540');
const ROCK = new THREE.Color('#9a9184');
const ROCK_DARK = new THREE.Color('#7d776e');

export function buildTerrain(quality: Quality, grassRadius: number): THREE.Mesh {
  // Polar grid: rings get further apart with distance, so vertices are dense where the
  // player walks and sparse on the far hills.
  const rings = quality === 'high' ? 120 : 90;
  const segments = quality === 'high' ? 200 : 140;
  const outer = 300;
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const normal = new THREE.Vector3();
  const color = new THREE.Color();
  for (let ring = 0; ring <= rings; ring++) {
    const radius = outer * (ring / rings) ** 1.8;
    for (let segment = 0; segment < segments; segment++) {
      const angle = (segment / segments) * Math.PI * 2;
      const x = VILLAGE_CENTER.x + Math.cos(angle) * radius;
      const z = VILLAGE_CENTER.y + Math.sin(angle) * radius;
      const y = terrainHeight(x, z);
      positions.push(x, y, z);
      terrainNormal(x, z, normal);
      normals.push(normal.x, normal.y, normal.z);

      // Paint: two greens in big soft patches, a few dry yellow fields, rock on steep faces.
      const patches = fbm(x * 0.03 + 11, z * 0.03 - 7, 3);
      color.copy(GRASS_MID).lerp(GRASS_LIGHT, smoothstep(0.35, 0.7, patches));
      color.lerp(GRASS_DRY, smoothstep(0.62, 0.8, fbm(x * 0.012 - 30, z * 0.012 + 5, 3)) * 0.8);
      const fromCenter = Math.hypot(x - VILLAGE_CENTER.x, z - VILLAGE_CENTER.y);
      color.lerp(GRASS_UNDER, 1 - smoothstep(grassRadius - 6, grassRadius, fromCenter));
      const steep = smoothstep(0.86, 0.66, normal.y);
      color.lerp(fbm(x * 0.2, y * 0.35, 2) > 0.5 ? ROCK : ROCK_DARK, steep);
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const next = (segment + 1) % segments;
      const a = ring * segments + segment;
      const b = ring * segments + next;
      const c = (ring + 1) * segments + segment;
      const d = (ring + 1) * segments + next;
      // Counter-clockwise seen from above, so the faces point up.
      indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();

  const material = toon('#ffffff', { vertexColors: true, rim: false, brushScale: 0.11, brushStrength: 0.16 });
  const ground = mesh(geometry, material, { castShadow: false });
  ground.userData.terrain = true;
  return tag(ground, 'grass', 0.3);
}

/** Which word a tap on the terrain means: grass nearby, hills and cliffs further out. */
export function terrainWordAt(point: THREE.Vector3): string {
  if (isWalkable(point.x, point.z)) return 'grass';
  return terrainNormal(point.x, point.z).y < 0.75 ? 'cliff' : 'hill';
}

// ── Far ridges ─────────────────────────────────────────────────────────

/**
 * A closed ring of mountains around the world: a strip of quads in polar coordinates whose
 * height follows noise along the ring. Several rings at increasing distance, each paler in
 * the haze, give the layered horizon.
 */
function ridgeRing(radius: number, depth: number, minHeight: number, maxHeight: number, seed: number, snowLine: number): THREE.Mesh {
  const random = seededRandom(seed);
  const offset = random() * 100;
  const segments = 220;
  const rows = 7;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rock = new THREE.Color('#8e9aa3');
  const rockWarm = new THREE.Color('#a39a8c');
  const snow = new THREE.Color('#f3f6f8');
  const color = new THREE.Color();
  for (let segment = 0; segment <= segments; segment++) {
    const angle = (segment / segments) * Math.PI * 2;
    // Sampling noise on a circle keeps the ring seamless where it closes.
    const nx = Math.cos(angle) * 3 + offset;
    const nz = Math.sin(angle) * 3 + offset;
    const peak = minHeight + (maxHeight - minHeight) * fbm(nx, nz, 4) ** 1.6 * 1.4;
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      const ridge = Math.sin(t * Math.PI) ** 0.7;
      const jag = (fbm(nx * 6 + row, nz * 6, 2) - 0.5) * 0.25;
      const height = peak * Math.max(0, ridge + jag * ridge) - 8;
      const r = radius + t * depth + (fbm(nx * 3, nz * 3 + row, 2) - 0.5) * depth * 0.3;
      positions.push(VILLAGE_CENTER.x + Math.cos(angle) * r, height, VILLAGE_CENTER.y + Math.sin(angle) * r);
      color.copy(rock).lerp(rockWarm, fbm(nx * 4, nz * 4, 2));
      if (height > snowLine) color.lerp(snow, smoothstep(snowLine, snowLine + 12, height + jag * 20));
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let segment = 0; segment < segments; segment++) {
    for (let row = 0; row < rows; row++) {
      const a = segment * (rows + 1) + row;
      const b = a + rows + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const ridge = mesh(geometry, toon('#ffffff', { vertexColors: true, rim: false, brushScale: 0.05, brushStrength: 0.18, side: THREE.DoubleSide }), {
    castShadow: false,
    receiveShadow: false,
  });
  return tag(ridge, 'mountain', 6);
}

export function buildRidges(): THREE.Group {
  const group = new THREE.Group();
  group.add(ridgeRing(290, 40, 30, 70, 3, 200));
  group.add(ridgeRing(335, 45, 55, 120, 8, 78));
  group.add(ridgeRing(375, 20, 90, 170, 13, 95));
  return group;
}
