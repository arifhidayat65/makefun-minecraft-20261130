// The walker: an AABB that slides against blocks, swims when the tide covers it,
// and holds breath. Also the voxel raycast the crosshair uses.
import { PLAYER, WORLD } from './config.js';

const THREE = window.THREE;

export function raycast(world, origin, dir, maxDist = PLAYER.reach) {
  let x = Math.floor(origin.x);
  let y = Math.floor(origin.y);
  let z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const invX = dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const invY = dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const invZ = dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity;
  let tMaxX = dir.x !== 0 ? (stepX > 0 ? x + 1 - origin.x : origin.x - x) * invX : Infinity;
  let tMaxY = dir.y !== 0 ? (stepY > 0 ? y + 1 - origin.y : origin.y - y) * invY : Infinity;
  let tMaxZ = dir.z !== 0 ? (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * invZ : Infinity;
  let nx = 0;
  let ny = 0;
  let nz = 0;
  let t = 0;

  for (let guard = 0; guard < 128; guard++) {
    const type = world.get(x, y, z);
    if (type !== 0 && y >= 0) return { x, y, z, nx, ny, nz, type };
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      x += stepX; t = tMaxX; tMaxX += invX; nx = -stepX; ny = 0; nz = 0;
    } else if (tMaxY < tMaxZ) {
      y += stepY; t = tMaxY; tMaxY += invY; nx = 0; ny = -stepY; nz = 0;
    } else {
      z += stepZ; t = tMaxZ; tMaxZ += invZ; nx = 0; ny = 0; nz = -stepZ;
    }
    if (t > maxDist) break;
  }
  return null;
}

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = new THREE.Vector3(32.5, 24, 32.5);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.inWater = false;
    this.breath = 1;
    this.swimming = false;
  }

  teleport(x, y, z) {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.onGround = false;
  }

  spawnAt(x, z) {
    const h = this.world.surface(x, z);
    this.teleport(x + 0.5, h + 1.05, z + 0.5);
  }

  collides() {
    const r = PLAYER.radius;
    const h = PLAYER.height;
    const x0 = Math.floor(this.pos.x - r);
    const x1 = Math.floor(this.pos.x + r - 1e-5);
    const y0 = Math.floor(this.pos.y);
    const y1 = Math.floor(this.pos.y + h - 1e-5);
    const z0 = Math.floor(this.pos.z - r);
    const z1 = Math.floor(this.pos.z + r - 1e-5);
    if (x0 < 0 || x1 >= WORLD.sx || z0 < 0 || z1 >= WORLD.sz) return true;
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (this.world.get(x, y, z) !== 0) return true;
        }
      }
    }
    return false;
  }

  attempt(axis, amount) {
    if (!amount) return;
    const steps = Math.ceil(Math.abs(amount) / 0.1);
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      this.pos[axis] += step;
      if (this.collides()) {
        this.pos[axis] -= step;
        if (axis === 'y') {
          if (step < 0) this.onGround = true;
          this.vel.y = 0;
        } else {
          this.vel[axis] = 0;
        }
        return;
      }
    }
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0023;
    this.pitch -= dy * 0.0023;
    const lim = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
  }

  update(dt, tideLevel, input) {
    const feetDepth = tideLevel - this.pos.y;
    this.inWater = feetDepth > 0.4;
    this.swimming = tideLevel > this.pos.y + PLAYER.height * 0.85;

    const forward = (input.keys['KeyW'] ? 1 : 0) - (input.keys['KeyS'] ? 1 : 0);
    const strafe = (input.keys['KeyD'] ? 1 : 0) - (input.keys['KeyA'] ? 1 : 0);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wx = -sin * forward + cos * strafe;
    let wz = -cos * forward - sin * strafe;
    const len = Math.hypot(wx, wz);
    if (len > 0) {
      wx /= len;
      wz /= len;
    }
    const sprinting = input.keys['ShiftLeft'] || input.keys['ShiftRight'];
    const speed = this.inWater ? PLAYER.swim : sprinting ? PLAYER.sprint : PLAYER.walk;
    const accel = this.onGround ? 14 : this.inWater ? 7 : 6;
    const blend = Math.min(1, dt * accel);
    this.vel.x += (wx * speed - this.vel.x) * blend;
    this.vel.z += (wz * speed - this.vel.z) * blend;

    const jumpHeld = !!input.keys['Space'];
    if (this.inWater) {
      this.vel.y -= 9 * dt;
      this.vel.y *= 1 - Math.min(1, dt * 3.4);
      if (jumpHeld) this.vel.y += 26 * dt;
      if (this.vel.y < -3.2) this.vel.y = -3.2;
      if (this.vel.y > 4.2) this.vel.y = 4.2;
    } else {
      this.vel.y -= PLAYER.gravity * dt;
      if (jumpHeld && this.onGround) {
        this.vel.y = PLAYER.jump;
        this.onGround = false;
      }
    }

    this.onGround = false;
    this.attempt('x', this.vel.x * dt);
    this.attempt('z', this.vel.z * dt);
    this.attempt('y', this.vel.y * dt);
    if (!this.onGround && this.vel.y <= 0) {
      const saved = this.pos.y;
      this.pos.y -= 0.07;
      if (this.collides()) this.onGround = true;
      this.pos.y = saved;
    }
    if (this.pos.y < -2) {
      this.pos.y = -2;
      this.vel.y = 0;
    }

    // breath: the tide is the only thing that can drown you
    const eyeY = this.pos.y + PLAYER.eye;
    const underwater = eyeY < tideLevel - 0.05;
    if (underwater) this.breath = Math.max(0, this.breath - dt / 5.5);
    else this.breath = Math.min(1, this.breath + dt / 2.2);
    return { underwater, drowning: this.breath <= 0 };
  }

  applyCamera(camera) {
    camera.position.set(this.pos.x, this.pos.y + PLAYER.eye, this.pos.z);
    camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
