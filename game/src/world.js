// The world: a 64 x 48 x 64 block island in a flat Uint8Array, plus the erosion
// bookkeeping that makes ground under the tide line temporary.
import { WORLD, SEA, SUNSHARDS, DISSOLVE_SECONDS } from './config.js';

export const SX = WORLD.sx;
export const SY = WORLD.sy;
export const SZ = WORLD.sz;
export const LAYER = SX * SZ;
export const index = (x, y, z) => x + z * SX + y * LAYER;

const mulberry32 = (a) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const hash2 = (x, z, seed) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

const smooth = (t) => t * t * (3 - 2 * t);

function valueNoise(x, z, seed) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const zf = smooth(z - zi);
  const a = hash2(xi, zi, seed);
  const b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed);
  const d = hash2(xi + 1, zi + 1, seed);
  const top = a + (b - a) * xf;
  const bottom = c + (d - c) * xf;
  return top + (bottom - top) * zf;
}

function fbm(x, z, seed, octaves) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, seed + i * 101) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

export class World {
  constructor(seed = 7) {
    this.seed = (seed >>> 0) || 7;
    this.data = new Uint8Array(SX * SY * SZ);
    this.placed = new Uint8Array(SX * SY * SZ);
    this.wet = new Float32Array(SX * SY * SZ);
    this.shards = new Map(); // voxel index -> { x, y, z }
    this.generate();
  }

  // ---- terrain -----------------------------------------------------------

  heightAt(x, z) {
    const base = fbm(x / 26, z / 26, this.seed, 3);
    const ridge = 1 - Math.abs(fbm(x / 13, z / 13, this.seed + 7, 2) * 2 - 1);
    let h = 11 + base * 13 + ridge * 5;
    const dx = (x - SX / 2) / (SX / 2);
    const dz = (z - SZ / 2) / (SZ / 2);
    const d = Math.sqrt(dx * dx + dz * dz);
    h -= Math.max(0, d - 0.5) * 30;
    return Math.max(3, Math.min(SY - 3, Math.floor(h)));
  }

  generate() {
    for (let z = 0; z < SZ; z++) {
      for (let x = 0; x < SX; x++) {
        const h = this.heightAt(x, z);
        for (let y = 0; y <= h; y++) {
          let type = 3;
          if (y === h) type = h <= SEA.high + 1 ? 4 : 1;
          else if (y > h - 3) type = 2;
          this.data[index(x, y, z)] = type;
        }
      }
    }
    this.plantTrees();
    this.plantShards();
  }

  plantTrees() {
    const rng = mulberry32(this.seed ^ 0x9e3779b9);
    let trees = 0;
    for (let attempt = 0; attempt < 1200 && trees < 26; attempt++) {
      const x = 3 + Math.floor(rng() * (SX - 6));
      const z = 3 + Math.floor(rng() * (SZ - 6));
      const h = this.surface(x, z);
      if (h < 21 || h > SY - 9) continue;
      if (this.get(x, h, z) !== 1) continue;
      const trunk = 3 + Math.floor(rng() * 3);
      for (let i = 1; i <= trunk; i++) this.data[index(x, h + i, z)] = 5;
      const top = h + trunk;
      for (let ly = top - 2; ly <= top; ly++) {
        const r = ly >= top - 1 ? 1 : 2;
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dz * dz > r * r + 0.6) continue;
            const px = x + dx;
            const pz = z + dz;
            if (px < 0 || px >= SX || pz < 0 || pz >= SZ) continue;
            if (this.get(px, ly, pz) === 0) this.data[index(px, ly, pz)] = 6;
          }
        }
      }
      trees++;
    }
  }

  plantShards() {
    const rng = mulberry32(this.seed ^ 0x51ed270b);
    const spots = [];
    for (let x = 2; x < SX - 2; x += 2) {
      for (let z = 2; z < SZ - 2; z += 2) {
        const h = this.surface(x, z);
        const t = this.get(x, h, z);
        if (h >= SEA.high + 1 && h <= SY - 6 && (t === 1 || t === 4)) {
          spots.push({ x, y: h, z, r: rng() });
        }
      }
    }
    spots.sort((a, b) => a.r - b.r);
    const chosen = [];
    for (const spot of spots) {
      if (chosen.length >= SUNSHARDS) break;
      let far = true;
      for (const c of chosen) {
        if (Math.hypot(c.x - spot.x, c.z - spot.z) < 7.5) { far = false; break; }
      }
      if (!far) continue;
      chosen.push(spot);
    }
    // A cramped seed may not fit twelve spread-out spots; fill from whatever is left.
    for (const spot of spots) {
      if (chosen.length >= SUNSHARDS) break;
      if (!chosen.includes(spot)) chosen.push(spot);
    }
    for (const spot of chosen) {
      this.data[index(spot.x, spot.y, spot.z)] = 7;
      this.shards.set(index(spot.x, spot.y, spot.z), { x: spot.x, y: spot.y, z: spot.z });
    }
  }

  // ---- access ------------------------------------------------------------

  get(x, y, z) {
    if (y < 0) return 3;
    if (y >= SY || x < 0 || x >= SX || z < 0 || z >= SZ) return 0;
    return this.data[x + z * SX + y * LAYER];
  }

  // Neighbour test for meshing: the world floor is opaque, the sides are open air.
  solidForMesh(x, y, z) {
    if (y < 0) return true;
    if (x < 0 || x >= SX || z < 0 || z >= SZ || y >= SY) return false;
    return this.data[x + z * SX + y * LAYER] !== 0;
  }

  isPlaced(x, y, z) {
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return false;
    return this.placed[x + z * SX + y * LAYER] === 1;
  }

  surface(x, z) {
    for (let y = SY - 1; y >= 0; y--) {
      if (this.get(x, y, z) !== 0) return y;
    }
    return 0;
  }

  set(x, y, z, type, placed = false) {
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return false;
    const i = x + z * SX + y * LAYER;
    this.data[i] = type;
    this.placed[i] = type !== 0 && placed ? 1 : 0;
    this.wet[i] = 0;
    this.shards.delete(i);
    return true;
  }

  // ---- erosion -----------------------------------------------------------

  exposed(x, y, z) {
    return (
      this.get(x + 1, y, z) === 0 || this.get(x - 1, y, z) === 0 ||
      this.get(x, y + 1, z) === 0 || this.get(x, y - 1, z) === 0 ||
      this.get(x, y, z + 1) === 0 || this.get(x, y, z - 1) === 0
    );
  }

  // Only the band the tide actually covers can give way; the deep floor and the
  // high ground are permanent. Submerged blocks soak, then slump into the sea.
  erode(level, dt, budget = 56) {
    const removed = [];
    const lost = [];
    for (let y = SEA.low; y <= SEA.high - 1; y++) {
      const submerged = y + 1 <= level;
      for (let z = 0; z < SZ; z++) {
        for (let x = 0; x < SX; x++) {
          const i = x + z * SX + y * LAYER;
          if (this.data[i] === 0) {
            if (this.wet[i] !== 0) this.wet[i] = 0;
            continue;
          }
          if (!submerged || !this.exposed(x, y, z)) {
            this.wet[i] = Math.max(0, this.wet[i] - dt * 2);
            continue;
          }
          this.wet[i] += dt;
          if (this.wet[i] >= DISSOLVE_SECONDS) {
            this.data[i] = 0;
            this.placed[i] = 0;
            this.wet[i] = 0;
            if (this.shards.has(i)) {
              this.shards.delete(i);
              lost.push(i);
            }
            removed.push(i);
            if (removed.length >= budget) return { removed, lost };
          }
        }
      }
    }
    return { removed, lost };
  }

  countSolid() {
    let n = 0;
    for (let i = 0; i < this.data.length; i++) if (this.data[i] !== 0) n++;
    return n;
  }
}
