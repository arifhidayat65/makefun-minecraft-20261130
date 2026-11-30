// HIGHWATER — entry point. Owns the three.js scene, the game state machine, and
// the loop that ties the world, the tide, the player and the HUD together.
import {
  WORLD, SEA, BLOCKS, PLAYER, SUNSHARDS, BEACON_HEIGHT, COLORS,
  SELECTABLE, ERODE_TICK, ERODE_BUDGET,
} from './config.js';
import { World, index, SX, SY, SZ } from './world.js';
import { ChunkRenderer, CHUNK } from './mesh.js';
import { Player, raycast } from './player.js';
import { Tide } from './tide.js';
import { Sfx } from './audio.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { stageShot } from './shots.js';

const THREE = window.THREE;
const params = new URLSearchParams(location.search);
const START_SEED = Number(params.get('seed')) || 7;
const SHOT_NAME = params.get('shot');
const SHOT_MODE = Boolean(SHOT_NAME);

const canvas = document.getElementById('view');
const overlay = document.getElementById('overlay');
const tint = document.getElementById('water-tint');

// ---- renderer -------------------------------------------------------------

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.sky);
scene.fog = new THREE.FogExp2(COLORS.fog, 0.0148);

const camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 600);
camera.rotation.order = 'YXZ';

scene.add(new THREE.HemisphereLight(0xdaf2ff, 0x4a5a40, 1.15));
scene.add(new THREE.AmbientLight(0x4a6b86, 0.55));
const sun = new THREE.DirectionalLight(0xfff0d2, 1.05);
sun.position.set(64, 104, 34);
scene.add(sun);

const seabed = new THREE.Mesh(
  new THREE.PlaneGeometry(620, 620),
  new THREE.MeshLambertMaterial({ color: 0x0e2c40 }),
);
seabed.rotation.x = -Math.PI / 2;
seabed.position.set(SX / 2, SEA.low - 6, SZ / 2);
scene.add(seabed);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(620, 620, 48, 48),
  new THREE.MeshPhongMaterial({
    color: COLORS.water,
    transparent: true,
    opacity: 0.66,
    shininess: 110,
    specular: 0xa9e7ff,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
);
water.rotation.x = -Math.PI / 2;
water.position.set(SX / 2, SEA.low, SZ / 2);
water.renderOrder = 2;
scene.add(water);
const waterBase = water.geometry.attributes.position.array.slice();

const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)),
  new THREE.LineBasicMaterial({ color: 0xbdf6ff, transparent: true, opacity: 0.85 }),
);
highlight.visible = false;
scene.add(highlight);

const shardGroup = new THREE.Group();
scene.add(shardGroup);
const shardGeo = new THREE.OctahedronGeometry(0.3, 0);
const shardMat = new THREE.MeshBasicMaterial({ color: COLORS.shard, transparent: true, opacity: 0.95 });

// ---- game state -----------------------------------------------------------

const game = {
  mode: 'title',
  seed: START_SEED,
  world: null,
  chunks: null,
  player: null,
  tide: new Tide(),
  sfx: new Sfx(),
  hud: new Hud(),
  shardsGot: 0,
  shardsLost: 0,
  towerHeight: 0,
  selected: 0,
  breath: 1,
  underwater: false,
  time: 0,
  erosionClock: 0,
  target: null,
  camPos: null,
  camLook: null,
  dirty: new Set(),
  towerCols: new Map(),
  shardMeshes: new Map(),
};

const input = new Input(canvas);

const chunkKey = (x, z) => `${(x / CHUNK) | 0},${(z / CHUNK) | 0}`;

function findSpawn() {
  let best = { x: 32, z: 32, h: 0 };
  for (let z = 18; z < 46; z++) {
    for (let x = 18; x < 46; x++) {
      const h = game.world.surface(x, z);
      if (h > best.h && game.world.get(x, h + 1, z) === 0 && game.world.get(x, h + 2, z) === 0) {
        best = { x, z, h };
      }
    }
  }
  return best;
}

function refreshShards() {
  for (const mesh of game.shardMeshes.values()) shardGroup.remove(mesh);
  game.shardMeshes.clear();
  if (!game.world) return;
  for (const [i, shard] of game.world.shards) {
    const mesh = new THREE.Mesh(shardGeo, shardMat);
    mesh.position.set(shard.x + 0.5, shard.y + 1.22, shard.z + 0.5);
    shardGroup.add(mesh);
    game.shardMeshes.set(i, mesh);
  }
}

function recomputeColumn(x, z) {
  let run = 0;
  let best = 0;
  for (let y = SEA.high; y < SY; y++) {
    const i = index(x, y, z);
    if (game.world.data[i] !== 0 && game.world.placed[i] === 1) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }
  const key = `${x},${z}`;
  if (best > 0) game.towerCols.set(key, best);
  else game.towerCols.delete(key);
  let max = 0;
  for (const value of game.towerCols.values()) if (value > max) max = value;
  game.towerHeight = max;
}

function refreshTower() {
  game.towerCols.clear();
  game.towerHeight = 0;
  for (let z = 0; z < SZ; z++) {
    for (let x = 0; x < SX; x++) {
      for (let y = SEA.high; y < SY; y++) {
        if (game.world.placed[index(x, y, z)] === 1) {
          recomputeColumn(x, z);
          break;
        }
      }
    }
  }
}

function reset(seed, options = {}) {
  if (game.chunks) game.chunks.destroy();
  game.seed = seed;
  game.world = new World(seed);
  game.chunks = new ChunkRenderer(scene, game.world);
  game.player = new Player(game.world);
  const spot = findSpawn();
  game.player.spawnAt(spot.x, spot.z);
  game.player.yaw = 0.7;
  game.tide = new Tide(0);
  game.shardsGot = 0;
  game.shardsLost = 0;
  game.towerHeight = 0;
  game.towerCols.clear();
  game.dirty.clear();
  game.erosionClock = 0;
  game.target = null;
  game.breath = 1;
  game.underwater = false;
  game.time = 0;
  highlight.visible = false;
  refreshShards();
  if (!options.quiet) input.clear();
  updateWater(0);
}

// ---- overlay --------------------------------------------------------------

function showOverlay(html, onClick, dim = false, title = false) {
  overlay.innerHTML = html;
  overlay.classList.remove('hidden');
  overlay.classList.toggle('dim', dim);
  overlay.classList.toggle('title', title);
  overlay.onclick = onClick;
}

function hideOverlay() {
  overlay.classList.add('hidden');
  overlay.onclick = null;
}

function titleHtml() {
  return `
    <div class="kicker">a voxel sandbox with a tide</div>
    <h1>HIGHWATER</h1>
    <div class="tag">the ground is only borrowed</div>
    <div class="body">
      Twelve sunshards are scattered across the high ground. Take all twelve, then raise a beacon
      six blocks above the tide line. Everything the sea covers is temporary: soak a block for a
      few seconds and it slumps away. Hold your breath.
    </div>
    <div class="keys">
      <span><b>WASD</b> move</span><span><b>SPACE</b> jump</span>
      <span><b>CLICK</b> break</span><span><b>RIGHT CLICK</b> build</span>
      <span><b>1-7</b> blocks</span><span><b>ESC</b> pause</span>
    </div>
    <button class="cta">Click to play</button>
    <div class="foot">seed ${game.seed}</div>`;
}

function showTitle() {
  game.hud.show(false);
  showOverlay(titleHtml(), () => startPlay(), false, true);
}

function showWin() {
  game.hud.show(true);
  showOverlay(
    `<div class="kicker">sunshards ${SUNSHARDS} / ${SUNSHARDS}</div>
     <h2>THE BEACON HOLDS</h2>
     <div class="tag">six blocks over the tide line</div>
     <div class="body">
       The water reached its ceiling and the tower kept its head above it. Whatever the sea
       swallows tonight, it will not swallow this.
     </div>
     <button class="cta">Sail again</button>
     <div class="foot">seed ${game.seed}</div>`,
    () => restart(),
    true,
  );
}

function showLose(title, body) {
  game.hud.show(false);
  showOverlay(
    `<div class="kicker">the tide wins</div>
     <h2>${title}</h2>
     <div class="tag">sunshards ${game.shardsGot} / ${SUNSHARDS}</div>
     <div class="body">${body}</div>
     <button class="cta">Try again</button>
     <div class="foot">seed ${game.seed}</div>`,
    () => restart(),
    true,
  );
}

function showPause() {
  showOverlay(
    `<div class="kicker">the tide keeps moving</div>
     <h2>PAUSED</h2>
     <div class="body">Water is patient. Click to pick the pick back up.</div>
     <button class="cta">Resume</button>`,
    () => resume(),
    true,
  );
}

// ---- state transitions ----------------------------------------------------

function setMode(mode) {
  game.mode = mode;
}

function setHud(visible) {
  game.hud.show(visible);
}

function startPlay() {
  game.sfx.unlock();
  hideOverlay();
  game.hud.show(true);
  game.mode = 'playing';
  input.clear();
  input.lock();
  game.player.applyCamera(camera);
}

function resume() {
  hideOverlay();
  game.mode = 'playing';
  input.clear();
  input.lock();
}

function pause() {
  if (game.mode !== 'playing') return;
  game.mode = 'paused';
  game.sfx.unlock();
  showPause();
}

function restart() {
  reset(game.seed);
  startPlay();
}

function win() {
  if (game.mode !== 'playing') return;
  game.mode = 'won';
  game.sfx.win();
  if (document.pointerLockElement) document.exitPointerLock();
  showWin();
}

function lose(title, body) {
  if (game.mode !== 'playing') return;
  game.mode = 'lost';
  game.underwater = false; // the tint follows the playing state; clear it for the card
  game.sfx.lose();
  if (document.pointerLockElement) document.exitPointerLock();
  showLose(title, body);
}

function maybeWin() {
  if (game.mode !== 'playing') return;
  if (game.shardsGot >= SUNSHARDS && game.towerHeight >= BEACON_HEIGHT) win();
}

// ---- actions --------------------------------------------------------------

function blockInPlayer(x, y, z) {
  const p = game.player.pos;
  const r = PLAYER.radius;
  const h = PLAYER.height;
  return (
    x + 1 > p.x - r && x < p.x + r &&
    z + 1 > p.z - r && z < p.z + r &&
    y + 1 > p.y && y < p.y + h
  );
}

function selectSlot(i) {
  if (i < 0 || i >= SELECTABLE.length) return;
  game.selected = i;
  game.hud.select(i);
  game.sfx.blip(520 + i * 45, 0.05, 'triangle', 0.14);
}

function breakBlock() {
  if (game.mode !== 'playing' || !game.target) return;
  const { x, y, z } = game.target;
  const i = index(x, y, z);
  const wasShard = game.world.shards.has(i);
  game.world.set(x, y, z, 0);
  game.dirty.add(chunkKey(x, z));
  if (wasShard) {
    game.shardsGot++;
    const mesh = game.shardMeshes.get(i);
    if (mesh) {
      shardGroup.remove(mesh);
      game.shardMeshes.delete(i);
    }
    game.sfx.collect();
  } else {
    game.sfx.mine();
  }
  recomputeColumn(x, z);
  maybeWin();
}

function placeBlock(x, y, z, type) {
  if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return false;
  if (game.world.get(x, y, z) !== 0) return false;
  game.world.set(x, y, z, type, true);
  game.dirty.add(chunkKey(x, z));
  recomputeColumn(x, z);
  return true;
}

function placeFromAim() {
  if (game.mode !== 'playing' || !game.target) return;
  const { x, y, z, nx, ny, nz } = game.target;
  const px = x + nx;
  const py = y + ny;
  const pz = z + nz;
  if (px < 0 || px >= SX || py < 0 || py >= SY || pz < 0 || pz >= SZ) return;
  if (game.world.get(px, py, pz) !== 0) return;
  if (blockInPlayer(px, py, pz)) {
    game.sfx.denied();
    return;
  }
  if (!placeBlock(px, py, pz, SELECTABLE[game.selected])) return;
  game.sfx.place();
  maybeWin();
}

function collectShards(n) {
  const keys = [...game.world.shards.keys()].slice(0, n);
  for (const i of keys) {
    const shard = game.world.shards.get(i);
    game.world.set(shard.x, shard.y, shard.z, 0);
    game.shardsGot++;
    game.dirty.add(chunkKey(shard.x, shard.z));
    recomputeColumn(shard.x, shard.z);
  }
  flushDirty();
  refreshShards();
}

// ---- world upkeep ---------------------------------------------------------

function flushDirty() {
  if (game.dirty.size === 0) return;
  for (const key of game.dirty) {
    const [cx, cz] = key.split(',').map(Number);
    game.chunks.rebuildChunk(cx, cz);
  }
  game.dirty.clear();
}

function erodeTick(dt) {
  const result = game.world.erode(game.tide.level, dt, ERODE_BUDGET);
  if (result.removed.length === 0) return;
  for (const i of result.removed) {
    const y = Math.floor(i / (SX * SZ));
    const rest = i - y * SX * SZ;
    const z = Math.floor(rest / SX);
    const x = rest - z * SX;
    game.dirty.add(chunkKey(x, z));
    recomputeColumn(x, z);
  }
  for (const i of result.lost) {
    game.shardsLost++;
    const mesh = game.shardMeshes.get(i);
    if (mesh) {
      shardGroup.remove(mesh);
      game.shardMeshes.delete(i);
    }
  }
  if (result.lost.length > 0 && game.mode === 'playing') {
    lose('THE TIDE TOOK A SUNSHARD', 'It slipped under before you reached it. The beacon needs all twelve.');
  }
}

function updateWater(dt) {
  water.position.y = game.tide.level;
  const positions = water.geometry.attributes.position;
  const t = game.time;
  for (let i = 0; i < positions.count; i++) {
    const x = waterBase[i * 3];
    const y = waterBase[i * 3 + 1];
    positions.array[i * 3 + 2] = Math.sin(x * 0.16 + t * 1.1) * 0.16 + Math.cos(y * 0.21 - t * 1.4) * 0.12;
  }
  positions.needsUpdate = true;
  water.material.color.setHex(COLORS.water);
  water.material.opacity = 0.68 + game.tide.height * 0.1;
}

function animateShards(dt) {
  let phase = 0;
  for (const mesh of game.shardMeshes.values()) {
    phase += 1.7;
    mesh.rotation.y += dt * 1.6;
    mesh.position.y += Math.sin(game.time * 2.2 + phase) * 0.0022;
  }
}

function updateTarget() {
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
  const hit = raycast(game.world, camera.position, dir, PLAYER.reach);
  game.target = hit;
  if (hit) {
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  } else {
    highlight.visible = false;
  }
}

function orbit(dt) {
  const a = game.time * 0.075 + 0.9;
  camera.position.set(32 + Math.cos(a) * 46, 33 + Math.sin(game.time * 0.23) * 2.4, 32 + Math.sin(a) * 46);
  // Aim left of and above the island so it frames into the lower right, clear of
  // the title column (right = (sin a, 0, -cos a) for a camera orbiting the centre).
  camera.lookAt(32 - Math.sin(a) * 13, 25, 32 + Math.cos(a) * 13);
}

// ---- loop -----------------------------------------------------------------

function update(dt) {
  game.time += dt;

  if (game.mode === 'playing') {
    const mouse = input.consumeMouse();
    if (mouse.dx || mouse.dy) game.player.look(mouse.dx, mouse.dy);
    game.tide.update(dt);
    const res = game.player.update(dt, game.tide.level, input);
    game.underwater = res.underwater;
    game.breath = game.player.breath;
    game.erosionClock += dt;
    if (game.erosionClock >= ERODE_TICK) {
      erodeTick(game.erosionClock);
      game.erosionClock = 0;
    }
    updateWater(dt);
    animateShards(dt);
    if (res.drowning) {
      lose('YOU DROWNED', 'The sea filled your lungs while the beacon was still short.');
    }
    updateTarget();
    game.player.applyCamera(camera);
    flushDirty();
    game.hud.update(game);
  } else if (game.mode === 'title') {
    game.tide.update(dt * 1.3);
    updateWater(dt);
    animateShards(dt);
    orbit(dt);
    game.hud.update(game);
  } else if (game.mode === 'shot') {
    updateWater(dt);
    animateShards(dt);
    game.erosionClock += dt;
    if (game.erosionClock >= ERODE_TICK) {
      erodeTick(game.erosionClock);
      game.erosionClock = 0;
    }
    flushDirty();
    game.hud.update(game);
  } else {
    updateWater(dt);
    animateShards(dt);
    game.hud.update(game);
  }

  tint.style.opacity = game.underwater ? '1' : '0';
}

let last = performance.now();
let frames = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  renderer.render(scene, camera);
  frames++;
  if (SHOT_MODE && frames >= 8) window.__shotReady = true;
  requestAnimationFrame(frame);
}

// ---- wiring ---------------------------------------------------------------

input.onDigit = (n) => selectSlot(n - 1);
input.onBreak = () => breakBlock();
input.onPlace = () => placeFromAim();
input.onLockChange = (locked) => {
  if (!locked && game.mode === 'playing' && !SHOT_MODE) pause();
};

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

game.reset = reset;
game.setMode = setMode;
game.setHud = setHud;
game.showTitle = showTitle;
game.showWin = showWin;
game.showLose = showLose;
game.placeBlock = (x, y, z, type) => placeBlock(x, y, z, type);
game.collectShards = collectShards;
game.refreshShards = refreshShards;
game.refreshTower = refreshTower;
game.camera = camera;
game.hideOverlay = hideOverlay;

reset(START_SEED, { quiet: true });

if (SHOT_MODE) {
  game.mode = 'title';
  stageShot(game, SHOT_NAME, START_SEED);
  if (game.mode === 'shot') game.hud.show(true);
} else {
  showTitle();
}

window.__highwater = game;
requestAnimationFrame(frame);
