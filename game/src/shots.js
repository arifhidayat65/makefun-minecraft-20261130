// Staged scenes for ?shot=start|play|build|end&seed=N. Each one rebuilds the
// world, poses the camera and the tide, and then leaves the normal loop running
// so the page renders itself; main.js sets window.__shotReady once frames pass.
import { SEA, BEACON_HEIGHT, SUNSHARDS } from './config.js';

// Let the sea stand at `level` for a while so the shore has really been eaten.
function soak(game, level, seconds) {
  const ticks = Math.max(1, Math.round(seconds / 0.2));
  for (let i = 0; i < ticks; i++) {
    const res = game.world.erode(level, 0.2, 80);
    if (res.removed.length === 0 && i > 30) break;
  }
  game.chunks.rebuildAll();
  game.refreshShards();
  game.refreshTower();
}

// A ledge with air above and a view out: used for the first-person shot.
function standSpot(world, minH) {
  let best = { x: 32, z: 32, h: world.surface(32, 32) };
  let score = -Infinity;
  for (let z = 7; z < 57; z++) {
    for (let x = 7; x < 57; x++) {
      const h = world.surface(x, z);
      if (h < minH) continue;
      if (world.get(x, h + 1, z) || world.get(x, h + 2, z) || world.get(x, h + 3, z)) continue;
      let hugged = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (world.get(x + dx, h + 1, z + dz) || world.get(x + dx, h + 2, z + dz)) hugged++;
      }
      const radial = Math.hypot(x - 32, z - 32);
      const s = (3 - hugged) * 3 + h * 0.55 - Math.abs(radial - 13) * 1.1;
      if (s > score) {
        score = s;
        best = { x, z, h };
      }
    }
  }
  return best;
}

// An open column on the high ground: room above for a beacon, no trees on it.
function towerSpot(world, minH, maxH) {
  let best = { x: 32, z: 32, h: world.surface(32, 32) };
  let score = -Infinity;
  for (let z = 10; z < 54; z++) {
    for (let x = 10; x < 54; x++) {
      const h = world.surface(x, z);
      if (h < minH || h > maxH) continue;
      let clear = true;
      for (let y = h + 1; y <= h + 11; y++) if (world.get(x, y, z)) clear = false;
      if (!clear) continue;
      let trees = 0;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) if (world.get(x + dx, h + 3, z + dz) === 6) trees++;
      }
      const s = h * 0.5 - trees * 2 - Math.abs(Math.hypot(x - 32, z - 32) - 9) * 1.4;
      if (s > score) {
        score = s;
        best = { x, z, h };
      }
    }
  }
  return best;
}

export function stageShot(game, name, seed) {
  game.reset(seed, { quiet: true });
  const world = game.world;
  const player = game.player;
  game.camPos = null;
  game.camLook = null;

  if (name === 'start') {
    game.tide.t = 44;
    game.tide.update(0);
    soak(game, game.tide.level, 9);
    game.setMode('title');
    game.showTitle();
    return;
  }

  if (name === 'play') {
    game.tide.t = 33;
    game.tide.update(0);
    soak(game, game.tide.level, 9);
    const spot = standSpot(world, SEA.high + 1);
    player.teleport(spot.x + 0.5, spot.h + 1.02, spot.z + 0.5);
    const toCentre = Math.hypot(32 - spot.x, 32 - spot.z);
    const facing = Math.atan2((32 - spot.x) / toCentre, (32 - spot.z) / toCentre);
    player.yaw = facing + Math.PI * 0.74;
    player.pitch = -0.3;
    game.collectShards(4);
    game.setMode('shot');
    game.hideOverlay();
    game.setHud(true);
    player.applyCamera(game.camera);
    return;
  }

  if (name === 'build') {
    game.tide.t = 35;
    game.tide.update(0);
    soak(game, game.tide.level, 13);
    const spot = towerSpot(world, 19, 24);
    const base = world.surface(spot.x, spot.z) + 1;
    for (let i = 0; i < BEACON_HEIGHT + 4; i++) {
      const type = i >= BEACON_HEIGHT + 2 ? 7 : i % 2 === 0 ? 3 : 5;
      game.placeBlock(spot.x, base + i, spot.z, type);
    }
    game.collectShards(8);
    game.setMode('shot');
    game.hideOverlay();
    game.setHud(true);
    game.camera.position.set(spot.x + 8, base + 12, spot.z + 10);
    game.camera.lookAt(spot.x + 0.5, base + 4.5, spot.z + 0.5);
    return;
  }

  if (name === 'end') {
    game.tide.t = 47;
    game.tide.update(0);
    soak(game, game.tide.level, 11);
    const spot = towerSpot(world, 19, 24);
    const base = world.surface(spot.x, spot.z) + 1;
    for (let i = 0; i < BEACON_HEIGHT + 5; i++) {
      const type = i >= BEACON_HEIGHT + 3 ? 7 : i % 3 === 0 ? 5 : 3;
      game.placeBlock(spot.x, base + i, spot.z, type);
    }
    game.collectShards(SUNSHARDS);
    game.setMode('won');
    game.showWin();
    game.camera.position.set(spot.x - 16, base + 13, spot.z + 13);
    game.camera.lookAt(spot.x - 2, base + 2.5, spot.z);
    return;
  }

  game.setMode('title');
  game.showTitle();
}
