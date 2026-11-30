// The overlay HUD: sunshards, beacon height, tide clock, breath and hotbar.
// Every value is compared to the last one written so the DOM is left alone on
// frames where nothing changed.
import { SUNSHARDS, BEACON_HEIGHT, BLOCKS, SELECTABLE } from './config.js';

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;

export class Hud {
  constructor() {
    this.root = document.getElementById('hud');
    this.shardsEl = document.getElementById('hudShards');
    this.pipsEl = document.getElementById('hudPips');
    this.towerEl = document.getElementById('hudTower');
    this.tideState = document.getElementById('hudTideState');
    this.tideTime = document.getElementById('hudTideTime');
    this.tideFill = document.getElementById('hudTideFill');
    this.breathBox = document.getElementById('hudBreath');
    this.breathFill = document.getElementById('hudBreathFill');
    this.blockName = document.getElementById('hudBlockName');
    this.hotbar = document.getElementById('hudHotbar');
    this.last = {};

    this.pips = [];
    for (let i = 0; i < SUNSHARDS; i++) {
      const pip = document.createElement('i');
      this.pipsEl.appendChild(pip);
      this.pips.push(pip);
    }

    this.slots = [];
    SELECTABLE.forEach((type, i) => {
      const def = BLOCKS[type];
      const slot = document.createElement('div');
      slot.className = 'slot';
      const key = document.createElement('span');
      key.className = 'key';
      key.textContent = String(i + 1);
      const swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.style.background = hex(def.top);
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = def.name;
      slot.append(key, swatch, name);
      this.hotbar.appendChild(slot);
      this.slots.push(slot);
    });
    this.select(0);
  }

  show(visible) {
    this.root.classList.toggle('hidden', !visible);
  }

  select(index) {
    this.slots.forEach((slot, i) => slot.classList.toggle('active', i === index));
    this.blockName.textContent = BLOCKS[SELECTABLE[index]].name;
  }

  update(game) {
    const got = game.shardsGot;
    if (this.last.shards !== got) {
      this.last.shards = got;
      this.shardsEl.textContent = String(got).padStart(2, '0');
      this.pips.forEach((pip, i) => pip.classList.toggle('on', i < got));
    }

    const tower = Math.min(BEACON_HEIGHT, game.towerHeight);
    if (this.last.tower !== tower) {
      this.last.tower = tower;
      this.towerEl.textContent = String(tower);
    }

    const phase = game.tide.label;
    if (this.last.phase !== phase) {
      this.last.phase = phase;
      this.tideState.textContent = phase;
      this.tideState.style.color = phase === 'RISING' ? '#ffc98a' : '#8ef0ff';
    }
    const clock = game.tide.clock;
    if (this.last.clock !== clock) {
      this.last.clock = clock;
      this.tideTime.textContent = `next ${clock}`;
    }
    const fill = `${Math.round(game.tide.height * 100)}%`;
    if (this.last.fill !== fill) {
      this.last.fill = fill;
      this.tideFill.style.width = fill;
    }

    const showBreath = game.underwater || game.breath < 0.999;
    if (this.last.breathOn !== showBreath) {
      this.last.breathOn = showBreath;
      this.breathBox.classList.toggle('hidden', !showBreath);
    }
    if (showBreath) {
      const w = `${Math.max(0, Math.round(game.breath * 100))}%`;
      if (this.last.breathW !== w) {
        this.last.breathW = w;
        this.breathFill.style.width = w;
        this.breathBox.classList.toggle('low', game.breath < 0.4);
      }
    }
  }
}
