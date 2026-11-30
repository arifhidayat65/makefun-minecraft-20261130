// Turns voxels into one BufferGeometry per 16 x 16 column, so a broken block only
// rebuilds its own chunk. Face colours are baked as vertex colours with a shade
// per face direction, which is what gives the blocks their chunky read.
import { WORLD, BLOCKS } from './config.js';

const THREE = window.THREE;

export const CHUNK = 16;
export const CHUNKS_X = Math.ceil(WORLD.sx / CHUNK);
export const CHUNKS_Z = Math.ceil(WORLD.sz / CHUNK);

const FACES = [
  { dir: [1, 0, 0], shade: 0.8, corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
  { dir: [-1, 0, 0], shade: 0.7, corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { dir: [0, 1, 0], shade: 1.0, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { dir: [0, -1, 0], shade: 0.52, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { dir: [0, 0, 1], shade: 0.9, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { dir: [0, 0, -1], shade: 0.66, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

// Make every quad wind counter-clockwise when seen from outside its block.
for (const face of FACES) {
  const [a, b, c] = face.corners;
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [
    e1[1] * e2[2] - e1[2] * e2[1],
    e1[2] * e2[0] - e1[0] * e2[2],
    e1[0] * e2[1] - e1[1] * e2[0],
  ];
  const dot = n[0] * face.dir[0] + n[1] * face.dir[1] + n[2] * face.dir[2];
  face.order = dot < 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
}

const tint = (hex, k) => [
  (((hex >> 16) & 255) / 255) * k,
  (((hex >> 8) & 255) / 255) * k,
  ((hex & 255) / 255) * k,
];

export function buildChunkGeometry(world, cx, cz) {
  const positions = [];
  const normals = [];
  const colors = [];
  const x0 = cx * CHUNK;
  const z0 = cz * CHUNK;
  const x1 = Math.min(x0 + CHUNK, WORLD.sx);
  const z1 = Math.min(z0 + CHUNK, WORLD.sz);

  for (let y = 0; y < WORLD.sy; y++) {
    for (let z = z0; z < z1; z++) {
      for (let x = x0; x < x1; x++) {
        const type = world.get(x, y, z);
        if (type === 0) continue;
        const def = BLOCKS[type] || BLOCKS[3];
        // a per-block jitter keeps large flat faces from looking like plastic
        const jitter = 0.9 + 0.2 * (((x * 7 + y * 13 + z * 3) % 11) / 10);
        for (const face of FACES) {
          if (world.solidForMesh(x + face.dir[0], y + face.dir[1], z + face.dir[2])) continue;
          const hex = face.dir[1] > 0 ? def.top : face.dir[1] < 0 ? def.bottom : def.side;
          const rgb = tint(hex, face.shade * jitter);
          for (const k of face.order) {
            const c = face.corners[k];
            positions.push(x + c[0], y + c[1], z + c[2]);
            normals.push(face.dir[0], face.dir[1], face.dir[2]);
            colors.push(rgb[0], rgb[1], rgb[2]);
          }
        }
      }
    }
  }

  if (positions.length === 0) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export class ChunkRenderer {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.meshes = new Map();
    this.rebuildAll();
  }

  rebuildAll() {
    this.disposeAll();
    for (let cx = 0; cx < CHUNKS_X; cx++) {
      for (let cz = 0; cz < CHUNKS_Z; cz++) this.rebuildChunk(cx, cz);
    }
  }

  rebuildChunk(cx, cz) {
    const key = `${cx},${cz}`;
    const old = this.meshes.get(key);
    if (old) {
      this.group.remove(old);
      old.geometry.dispose();
      this.meshes.delete(key);
    }
    const geometry = buildChunkGeometry(this.world, cx, cz);
    if (!geometry) return;
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.group.add(mesh);
    this.meshes.set(key, mesh);
  }

  disposeAll() {
    for (const [, mesh] of this.meshes) {
      this.group.remove(mesh);
      mesh.geometry.dispose();
    }
    this.meshes.clear();
    this.group.clear();
  }

  destroy() {
    this.disposeAll();
    this.scene.remove(this.group);
  }
}
