// Finding a way around walls and furniture, for scenes with rooms: a grid over the floor
// marks where the learner fits, A* finds a path between cells, and the path is pulled
// straight wherever nothing is in the way. Built once per scene; a path takes a millisecond.

import * as THREE from 'three';
import type { BoxCollider, CircleCollider, Ground } from '../world/player';

export interface NavBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// The learner's body radius (player.ts) plus a little room, so paths don't scrape walls.
const CLEARANCE = 0.34;

export class NavGrid {
  private readonly columns: number;
  private readonly rows: number;
  private readonly free: Uint8Array;

  constructor(
    private readonly bounds: NavBounds,
    ground: Ground,
    circles: CircleCollider[],
    boxes: BoxCollider[],
    private readonly cell = 0.2,
  ) {
    this.columns = Math.ceil((bounds.maxX - bounds.minX) / cell);
    this.rows = Math.ceil((bounds.maxZ - bounds.minZ) / cell);
    this.free = new Uint8Array(this.columns * this.rows);
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        const x = bounds.minX + (column + 0.5) * cell;
        const z = bounds.minZ + (row + 0.5) * cell;
        const blocked =
          !ground.isWalkable(x, z) ||
          boxes.some((rect) => x > rect.minX - CLEARANCE && x < rect.maxX + CLEARANCE && z > rect.minZ - CLEARANCE && z < rect.maxZ + CLEARANCE) ||
          circles.some((circle) => Math.hypot(x - circle.x, z - circle.z) < circle.radius + CLEARANCE);
        this.free[row * this.columns + column] = blocked ? 0 : 1;
      }
    }
  }

  /** Waypoints from one point to another (the start left out), or null if there is no way. */
  path(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3[] | null {
    const start = this.nearestFree(this.cellOf(from.x, from.z));
    const goal = this.nearestFree(this.cellOf(to.x, to.z));
    if (start === null || goal === null) return null;
    const cells = this.search(start, goal);
    if (!cells) return null;
    const points = cells.map((index) => this.centre(index));
    // The goal cell's centre stands in for the exact point only if the point is blocked.
    if (this.free[this.cellOf(to.x, to.z)] && goal === this.cellOf(to.x, to.z)) points[points.length - 1] = new THREE.Vector3(to.x, 0, to.z);
    return this.straighten(new THREE.Vector3(from.x, 0, from.z), points);
  }

  private cellOf(x: number, z: number): number {
    const column = THREE.MathUtils.clamp(Math.floor((x - this.bounds.minX) / this.cell), 0, this.columns - 1);
    const row = THREE.MathUtils.clamp(Math.floor((z - this.bounds.minZ) / this.cell), 0, this.rows - 1);
    return row * this.columns + column;
  }

  private centre(index: number): THREE.Vector3 {
    const column = index % this.columns;
    const row = Math.floor(index / this.columns);
    return new THREE.Vector3(this.bounds.minX + (column + 0.5) * this.cell, 0, this.bounds.minZ + (row + 0.5) * this.cell);
  }

  /** The closest walkable cell (a tap on a bed means "go next to the bed"). */
  private nearestFree(index: number): number | null {
    if (this.free[index]) return index;
    const column = index % this.columns;
    const row = Math.floor(index / this.columns);
    for (let radius = 1; radius < 12; radius++) {
      let best: number | null = null;
      let bestDistance = Infinity;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
          const ringColumn = column + dx;
          const ringRow = row + dz;
          if (ringColumn < 0 || ringRow < 0 || ringColumn >= this.columns || ringRow >= this.rows) continue;
          const candidate = ringRow * this.columns + ringColumn;
          const distance = dx * dx + dz * dz;
          if (this.free[candidate] && distance < bestDistance) {
            best = candidate;
            bestDistance = distance;
          }
        }
      }
      if (best !== null) return best;
    }
    return null;
  }

  private search(start: number, goal: number): number[] | null {
    const count = this.free.length;
    const cost = new Float32Array(count).fill(Infinity);
    const came = new Int32Array(count).fill(-1);
    const closed = new Uint8Array(count);
    const goalColumn = goal % this.columns;
    const goalRow = Math.floor(goal / this.columns);
    const heuristic = (index: number) => {
      const dx = Math.abs((index % this.columns) - goalColumn);
      const dz = Math.abs(Math.floor(index / this.columns) - goalRow);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };
    const open = new MinHeap();
    cost[start] = 0;
    open.push(start, heuristic(start));
    while (open.size > 0) {
      const current = open.pop();
      if (current === goal) break;
      if (closed[current]) continue;
      closed[current] = 1;
      const column = current % this.columns;
      const row = Math.floor(current / this.columns);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const nextColumn = column + dx;
          const nextRow = row + dz;
          if (nextColumn < 0 || nextRow < 0 || nextColumn >= this.columns || nextRow >= this.rows) continue;
          const next = nextRow * this.columns + nextColumn;
          if (!this.free[next] || closed[next]) continue;
          // No cutting corners past a wall's end.
          if (dx && dz && (!this.free[row * this.columns + nextColumn] || !this.free[nextRow * this.columns + column])) continue;
          const step = dx && dz ? Math.SQRT2 : 1;
          if (cost[current] + step < cost[next]) {
            cost[next] = cost[current] + step;
            came[next] = current;
            open.push(next, cost[next] + heuristic(next));
          }
        }
      }
    }
    if (start !== goal && came[goal] === -1) return null;
    const cells: number[] = [];
    for (let index = goal; index !== start && index !== -1; index = came[index]) cells.push(index);
    return cells.reverse();
  }

  /** Drop every waypoint the learner can skip by walking straight to a later one. */
  private straighten(from: THREE.Vector3, points: THREE.Vector3[]): THREE.Vector3[] {
    const result: THREE.Vector3[] = [];
    let anchor = from;
    let index = 0;
    while (index < points.length) {
      let furthest = index;
      for (let next = points.length - 1; next > index; next--) {
        if (this.clear(anchor, points[next])) {
          furthest = next;
          break;
        }
      }
      result.push(points[furthest]);
      anchor = points[furthest];
      index = furthest + 1;
    }
    return result;
  }

  private clear(from: THREE.Vector3, to: THREE.Vector3): boolean {
    const distance = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.ceil(distance / (this.cell * 0.5));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!this.free[this.cellOf(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t)]) return false;
    }
    return true;
  }
}

/** A binary heap of cell indices by priority, smallest first. */
class MinHeap {
  private readonly items: number[] = [];
  private readonly priorities: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, priority: number): void {
    this.items.push(item);
    this.priorities.push(priority);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.priorities[parent] <= this.priorities[index]) break;
      this.swap(parent, index);
      index = parent;
    }
  }

  pop(): number {
    const top = this.items[0];
    const lastItem = this.items.pop()!;
    const lastPriority = this.priorities.pop()!;
    if (this.items.length > 0) {
      this.items[0] = lastItem;
      this.priorities[0] = lastPriority;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < this.items.length && this.priorities[left] < this.priorities[smallest]) smallest = left;
        if (right < this.items.length && this.priorities[right] < this.priorities[smallest]) smallest = right;
        if (smallest === index) break;
        this.swap(smallest, index);
        index = smallest;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.items[a], this.items[b]] = [this.items[b], this.items[a]];
    [this.priorities[a], this.priorities[b]] = [this.priorities[b], this.priorities[a]];
  }
}
