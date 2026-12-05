// The simulation: a salvage tug working the derelict Halcyon ring station.
// Loop: SCAN a wreck (Q) -> fly to it -> hold SPACE to cut it free with the beam ->
// haul it back to the bay -> deposit for credits -> buy upgrades -> finish the manifest.
// Everything runs on a fixed 1/60 s step with delta time; the world is seeded, so a
// seed always replays the same field, the same debris drift and the same wreck scatter.
import { BAY, COLLIDE, CUT, PALETTE, PLANET, SCAN, SHIP, STATION, WRECKS, WORLD, UPGRADES } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_DEPOSIT = 4;
export const EVENT_WIN = 8;
export const EVENT_SCAN = 16;
export const EVENT_UPGRADE = 32;
export const EVENT_DOCK = 64;
export const EVENT_OVER = 128;

/** The broken gap in the ring: no hull there, and the tug can slip through it. */
const GAP_START = 0.25;
const GAP_END = 0.8;

function bayPoint() {
  return {
    x: STATION.x + Math.cos(BAY.angle) * (STATION.radius + 140),
    y: STATION.y + Math.sin(BAY.angle) * (STATION.radius + 140),
  };
}

function makeDebris(random) {
  const debris = [];
  const shapes = [
    [[-9, -4], [-3, -9], [7, -6], [9, 2], [3, 8], [-7, 6]],
    [[-6, -8], [5, -7], [8, 3], [-2, 8], [-8, 2]],
    [[-12, -3], [-4, -10], [10, -5], [12, 5], [-5, 9]],
    [[-4, -4], [4, -4], [5, 4], [-5, 4]],
    [[-8, -2], [0, -9], [9, -3], [6, 7], [-6, 8]],
  ];
  for (let i = 0; i < 55; i += 1) {
    // Keep the ring's bay lane and the wrecks clear of debris.
    let x = random.range(120, WORLD.width - 120);
    let y = random.range(120, WORLD.height - 120);
    const dStation = Math.hypot(x - STATION.x, y - STATION.y);
    if (Math.abs(dStation - STATION.radius) < 120) { x += 260; y += 180; }
    const bay = { x: STATION.x, y: STATION.y - STATION.radius - 140 };
    if (Math.hypot(x - bay.x, y - bay.y) < 220) { x += 300; y += 240; }
    let nearWreck = false;
    for (const w of WRECKS) {
      if (Math.hypot(x - w.x, y - w.y) < 110) nearWreck = true;
    }
    if (nearWreck) { x += 220; y -= 160; }
    debris.push({
      x, y,
      vx: random.range(-9, 9), vy: random.range(-7, 7),
      angle: random.range(0, Math.PI * 2), spin: random.range(-0.25, 0.25),
      r: random.range(5, 12),
      shape: random.pick(shapes),
      color: random.pick([PALETTE.debris1, PALETTE.debris2, PALETTE.debris3]),
    });
  }
  return debris;
}

export function createWorld(random) {
  const state = {
    time: 0, credits: 0, manifest: 0, won: false, elapsed: 0,
    ship: null, wrecks: [], debris: [], particles: [], floaters: [], log: [],
    target: -1, nav: null, scanCooldown: 0, ping: null,
    upgrades: { beam: false, tank: false, thrusters: false },
    camera: { x: STATION.x, y: STATION.y - 260, trauma: 0 },
    hitStop: 0, flash: 0,
  };

  function reset() {
    state.time = 0;
    state.credits = 0;
    state.manifest = 0;
    state.won = false;
    state.elapsed = 0;
    state.ship = {
      x: STATION.x, y: STATION.y - STATION.radius - 170,
      angle: -Math.PI / 2, vx: 0, vy: 0,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax, invincible: 0,
      cargo: -1, cutTarget: -1, cutProgress: 0, thrusting: false,
    };
    state.wrecks = WRECKS.map((w, i) => ({
      ...w,
      x: w.x + random.range(-40, 40),
      y: w.y + random.range(-40, 40),
      scanned: false, recovered: false, index: i,
    }));
    state.debris = makeDebris(random);
    state.particles = [];
    state.floaters = [];
    state.log = ['TUG KESTREL ON STATION', 'HALCYON RING: 6 WRECKS ON SCAN', 'PRESS Q TO SCAN'];
    state.target = -1;
    state.nav = null;
    state.scanCooldown = 0;
    state.ping = null;
    state.upgrades = { beam: false, tank: false, thrusters: false };
    state.camera = { x: state.ship.x, y: state.ship.y, trauma: 0 };
    state.hitStop = 0;
    state.flash = 0;
    state.lastHitLog = -99;
  }

  function logLine(line) {
    state.log.push(line);
    if (state.log.length > 5) state.log.shift();
  }

  function addFloater(x, y, text, color) {
    state.floaters.push({ x, y, text, color: color ?? PALETTE.hudGreen, life: 1.4 });
  }

  function spawnThruster() {
    const s = state.ship;
    const bx = s.x - Math.cos(s.angle) * 14;
    const by = s.y - Math.sin(s.angle) * 14;
    for (let i = 0; i < 2; i += 1) {
      state.particles.push({
        x: bx + random.range(-2, 2), y: by + random.range(-2, 2),
        vx: -Math.cos(s.angle) * random.range(60, 110) + random.range(-14, 14),
        vy: -Math.sin(s.angle) * random.range(60, 110) + random.range(-14, 14),
        life: random.range(0.25, 0.45), maxLife: 0.45, size: random.range(2, 4),
        color: random.pick(['#ff9a2e', '#ffd23a', '#ff6a1e', '#fff2a8']),
      });
    }
  }

  function spawnSparks(x, y) {
    for (let i = 0; i < 3; i += 1) {
      state.particles.push({
        x, y,
        vx: random.range(-90, 90), vy: random.range(-90, 90),
        life: random.range(0.2, 0.5), maxLife: 0.5, size: random.range(1, 3),
        color: random.pick([PALETTE.spark, PALETTE.beam, '#ffffff']),
      });
    }
  }

  function spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i += 1) {
      const a = random.range(0, Math.PI * 2);
      const sp = random.range(30, 160);
      state.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: random.range(0.4, 0.9), maxLife: 0.9, size: random.range(2, 4), color,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2 * dt);
      p.vy *= Math.exp(-2 * dt);
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floaters.length - 1; i >= 0; i -= 1) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= 14 * dt;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }
  }

  function scanForWreck() {
    const s = state.ship;
    let best = -1;
    let bestD = SCAN.range;
    for (const w of state.wrecks) {
      if (w.recovered || w.scanned) continue;
      const d = Math.hypot(w.x - s.x, w.y - s.y);
      if (d < bestD) { bestD = d; best = w.index; }
    }
    state.ping = { x: s.x, y: s.y, r: 12, life: 0.9 };
    state.scanCooldown = SCAN.cooldown;
    if (best >= 0) {
      state.wrecks[best].scanned = true;
      state.target = best;
      state.nav = { x: state.wrecks[best].x, y: state.wrecks[best].y };
      logLine(`SCAN: ${state.wrecks[best].name.split(',')[0].toUpperCase()}`);
      return EVENT_SCAN;
    }
    logLine('SCAN: NOTHING IN RANGE');
    return EVENT_SCAN;
  }

  function cutSalvage(dt, holding) {
    const s = state.ship;
    const w = state.target >= 0 ? state.wrecks[state.target] : null;
    if (!w || w.recovered) { s.cutTarget = -1; s.cutProgress = 0; return EVENT_NONE; }
    const d = Math.hypot(w.x - s.x, w.y - s.y);
    if (d > CUT.breakOff) {
      if (s.cutProgress > 0) { s.cutProgress = Math.max(0, s.cutProgress - dt * 0.5); }
      if (d > CUT.breakOff * 1.6) { s.cutTarget = -1; s.cutProgress = 0; }
      return EVENT_NONE;
    }
    if (d <= CUT.reach && holding && s.cargo < 0) {
      s.cutTarget = w.index;
      const seconds = state.upgrades.beam ? CUT.secondsMk2 : CUT.seconds;
      s.cutProgress += dt / seconds;
      const mx = (s.x + w.x) / 2;
      const my = (s.y + w.y) / 2;
      spawnSparks(mx, my);
      if (s.cutProgress >= 1) {
        w.recovered = true;
        s.cargo = w.index;
        s.cutTarget = -1;
        s.cutProgress = 0;
        state.hitStop = 0.09;
        state.camera.trauma = Math.min(1, state.camera.trauma + 0.35);
        spawnBurst(w.x, w.y, PALETTE.spark, 26);
        logLine(`CUT FREE: ${w.name.toUpperCase()}`);
        addFloater(w.x, w.y - 20, 'SALVAGE SECURED', PALETTE.spark);
        return EVENT_PICKUP;
      }
    } else {
      // Not holding the beam (or already hauling): no beam, progress bleeds off.
      s.cutTarget = -1;
      s.cutProgress = Math.max(0, s.cutProgress - dt * 0.5);
    }
    return EVENT_NONE;
  }

  function depositCargo() {
    const s = state.ship;
    if (s.cargo < 0) return EVENT_NONE;
    const bay = bayPoint();
    const d = Math.hypot(bay.x - s.x, bay.y - s.y);
    if (d > BAY.reach) return EVENT_NONE;
    const w = state.wrecks[s.cargo];
    state.credits += w.value;
    state.manifest += 1;
    s.cargo = -1;
    s.fuel = fuelMax();
    state.camera.trauma = Math.min(1, state.camera.trauma + 0.25);
    spawnBurst(bay.x, bay.y, PALETTE.hudGreen, 22);
    logLine(`HAULED: ${w.name.toUpperCase()} +${w.value} CR`);
    addFloater(bay.x, bay.y - 24, `+${w.value} CR`, PALETTE.hudGreen);
    if (state.manifest >= WRECKS.length) {
      state.won = true;
      logLine('MANIFEST COMPLETE');
      return EVENT_DEPOSIT | EVENT_WIN;
    }
    return EVENT_DEPOSIT;
  }

  function fuelMax() {
    return state.upgrades.tank ? SHIP.fuelMax + 50 : SHIP.fuelMax;
  }

  function buyUpgrade(key) {
    const s = state.ship;
    const bay = bayPoint();
    if (Math.hypot(bay.x - s.x, bay.y - s.y) > 220) return EVENT_NONE;
    const u = UPGRADES.find((o) => o.key === key);
    if (!u) return EVENT_NONE;
    const owned = u.key === '1' ? state.upgrades.beam : u.key === '2' ? state.upgrades.tank : state.upgrades.thrusters;
    if (owned || state.credits < u.cost) return EVENT_NONE;
    state.credits -= u.cost;
    if (u.key === '1') state.upgrades.beam = true;
    if (u.key === '2') { state.upgrades.tank = true; s.fuel = fuelMax(); }
    if (u.key === '3') state.upgrades.thrusters = true;
    logLine(`UPGRADE: ${u.name} INSTALLED`);
    addFloater(s.x, s.y - 24, u.name, PALETTE.hudGreen);
    return EVENT_UPGRADE;
  }

  function collideDebris() {
    const s = state.ship;
    if (s.invincible > 0) return EVENT_NONE;
    for (const d of state.debris) {
      const dx = s.x - d.x;
      const dy = s.y - d.y;
      const dist = Math.hypot(dx, dy);
      if (dist < d.r + SHIP.radius && dist > 0.01) {
        s.hull -= COLLIDE.damage;
        s.invincible = COLLIDE.invincible;
        const nx = dx / dist;
        const ny = dy / dist;
        s.vx = nx * 170 + d.vx;
        s.vy = ny * 170 + d.vy;
        state.camera.trauma = Math.min(1, state.camera.trauma + 0.55);
        spawnBurst(s.x, s.y, '#ff5a3c', 18);
        // Hull hits are throttled in the log: one line every 8 s, not a spam.
        if (state.time - state.lastHitLog > 8) {
          state.lastHitLog = state.time;
          logLine('HULL HIT: DEBRIS STRIKE');
        }
        return EVENT_HIT;
      }
    }
    return EVENT_NONE;
  }

  function collideRing() {
    const s = state.ship;
    if (s.invincible > 0) return EVENT_NONE;
    const dx = s.x - STATION.x;
    const dy = s.y - STATION.y;
    const dist = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const norm = angle < 0 ? angle + Math.PI * 2 : angle;
    const inGap = norm > GAP_START && norm < GAP_END;
    if (!inGap && Math.abs(dist - STATION.radius) < 16 && dist > 0.01) {
      s.hull -= 3;
      s.invincible = COLLIDE.invincible;
      const nx = dx / dist;
      const ny = dy / dist;
      const dot = s.vx * nx + s.vy * ny;
      s.vx -= 2 * dot * nx;
      s.vy -= 2 * dot * ny;
      s.vx *= COLLIDE.bounce;
      s.vy *= COLLIDE.bounce;
      // Push clear of the band so one graze cannot re-hit on the next step.
      s.x = STATION.x + nx * (STATION.radius + (dist > STATION.radius ? 20 : -20));
      s.y = STATION.y + ny * (STATION.radius + (dist > STATION.radius ? 20 : -20));
      state.camera.trauma = Math.min(1, state.camera.trauma + 0.4);
      spawnBurst(s.x, s.y, '#ff5a3c', 12);
      if (state.time - state.lastHitLog > 8) {
        state.lastHitLog = state.time;
        logLine('HULL HIT: RING CONTACT');
      }
      return EVENT_HIT;
    }
    return EVENT_NONE;
  }

  function updateCamera(dt) {
    const s = state.ship;
    const cam = state.camera;
    const dx = s.x - cam.x;
    const dy = s.y - cam.y;
    // Deadzone: the camera holds still while the tug stays near the centre.
    if (Math.abs(dx) > 70) cam.x += dx * (1 - Math.exp(-3.5 * dt));
    if (Math.abs(dy) > 50) cam.y += dy * (1 - Math.exp(-3.5 * dt));
    cam.x = Math.max(320, Math.min(WORLD.width - 320, cam.x));
    cam.y = Math.max(180, Math.min(WORLD.height - 180, cam.y));
    cam.trauma = Math.max(0, cam.trauma - 1.4 * dt);
  }

  function step(dt, input, attract) {
    state.time += dt;
    if (state.hitStop > 0) {
      state.hitStop -= dt;
      updateParticles(dt);
      return EVENT_NONE;
    }
    if (!state.won) state.elapsed += dt;
    const s = state.ship;
    let events = EVENT_NONE;

    if (attract) {
      // Title screen: the tug drifts a slow circle around the ring on its own.
      const a = state.time * 0.12;
      s.x = STATION.x + Math.cos(a) * (STATION.radius + 190);
      s.y = STATION.y + Math.sin(a) * (STATION.radius + 190);
      s.angle = a + Math.PI / 2;
      s.thrusting = true;
      spawnThruster();
    } else {
      // Acceleration + friction: speed builds and bleeds off, never snaps.
      const accel = SHIP.accel * (state.upgrades.thrusters ? 1.35 : 1);
      const maxSpeed = SHIP.maxSpeed * (state.upgrades.thrusters ? 1.2 : 1);
      s.angle += input.turn * 3.4 * dt;
      s.thrusting = input.thrust && s.fuel > 0;
      if (s.thrusting) {
        s.vx += Math.cos(s.angle) * accel * dt;
        s.vy += Math.sin(s.angle) * accel * dt;
        s.fuel = Math.max(0, s.fuel - SHIP.fuelDrain * dt);
        spawnThruster();
      } else if (input.brake) {
        const sp = Math.hypot(s.vx, s.vy);
        if (sp > 0) {
          const ns = Math.max(0, sp - SHIP.brake * dt);
          s.vx = (s.vx / sp) * ns;
          s.vy = (s.vy / sp) * ns;
        }
      }
      const damp = Math.exp(-(input.thrust ? 0.25 : 1.1) * dt);
      s.vx *= damp;
      s.vy *= damp;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > maxSpeed) {
        s.vx = (s.vx / speed) * maxSpeed;
        s.vy = (s.vy / speed) * maxSpeed;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.x = Math.max(40, Math.min(WORLD.width - 40, s.x));
      s.y = Math.max(40, Math.min(WORLD.height - 40, s.y));
      s.invincible = Math.max(0, s.invincible - dt);
      state.scanCooldown = Math.max(0, state.scanCooldown - dt);

      if (input.scan) events |= scanForWreck();
      events |= cutSalvage(dt, input.cut);
      events |= depositCargo();
      if (input.upgrade) events |= buyUpgrade(input.upgrade);
      events |= collideDebris();
      events |= collideRing();
      if (s.hull <= 0) {
        s.hull = 0;
        spawnBurst(s.x, s.y, '#ff5a3c', 40);
        state.camera.trauma = 1;
        return events | EVENT_OVER; // hull gone: the run ends (main.js shows the end screen)
      }
    }

    // Debris drifts and spins, forever.
    for (const d of state.debris) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle += d.spin * dt;
      if (d.x < 60) d.x = WORLD.width - 60;
      if (d.x > WORLD.width - 60) d.x = 60;
      if (d.y < 60) d.y = WORLD.height - 60;
      if (d.y > WORLD.height - 60) d.y = 60;
    }
    if (state.ping) {
      state.ping.r += 260 * dt;
      state.ping.life -= dt;
      if (state.ping.life <= 0) state.ping = null;
    }
    updateParticles(dt);
    updateCamera(dt);
    return events;
  }

  reset();
  return { state, reset, step, bayPoint, fuelMax };
}
