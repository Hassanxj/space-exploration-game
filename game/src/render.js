// The renderer: everything is drawn as chunky pixel art on a 640x360 buffer, then
// scaled 2x onto the 1280x720 canvas with smoothing off. The frame is dense on
// purpose — layered parallax nebula, a looming banded planet, a greebled ring station,
// drifting debris — never an empty black starfield. The HUD borrows the reference
// clip's language: lock-on corner brackets with a distance readout, READY ability
// buttons, a cockpit instrument strip with radar and gauges.
import { BAY, MOON, PALETTE, PLANET, SHIP, STATION, VIEW, WRECKS, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const GAP_START = 0.25;
const GAP_END = 0.8;

function bayPoint() {
  return {
    x: STATION.x + Math.cos(BAY.angle) * (STATION.radius + 140),
    y: STATION.y + Math.sin(BAY.angle) * (STATION.radius + 140),
  };
}

/** A dithered pixel blob: the building block of the nebula clouds. */
function blob(ctx, cx, cy, r, color, random) {
  ctx.fillStyle = color;
  const step = 4;
  for (let y = -r; y < r; y += step) {
    for (let x = -r; x < r; x += step) {
      const d = Math.hypot(x, y) / r;
      if (d < 1 && random.next() > d * d) ctx.fillRect(cx + x, cy + y, step, step);
    }
  }
}

export function createRenderer(canvas, random) {
  const ctx = canvas.getContext('2d');
  const buffer = document.createElement('canvas');
  buffer.width = VIEW.width;
  buffer.height = VIEW.height;
  const b = buffer.getContext('2d');
  b.imageSmoothingEnabled = false;

  // --- Pre-rendered art: the planet and three nebula clouds, drawn once. ---
  const planetCanvas = document.createElement('canvas');
  planetCanvas.width = PLANET.radius * 2;
  planetCanvas.height = PLANET.radius * 2;
  const pc = planetCanvas.getContext('2d');
  const PR = PLANET.radius;
  {
    const bands = [PALETTE.planetBand1, PALETTE.planetBand2, PALETTE.planetBand3, PALETTE.planetBand4, PALETTE.planetBand2, PALETTE.planetBand1, PALETTE.planetBand3];
    for (let i = 0; i < bands.length; i += 1) {
      pc.fillStyle = bands[i];
      const y0 = (i * PLANET.radius * 2) / bands.length;
      pc.fillRect(0, y0, PLANET.radius * 2, (PLANET.radius * 2) / bands.length + 2);
    }
    // Dithered cloud swirls across the bands.
    for (let i = 0; i < 120; i += 1) {
      pc.fillStyle = random.next() > 0.5 ? 'rgba(255, 220, 170, 0.25)' : 'rgba(60, 30, 10, 0.28)';
      const w = random.range(20, 90);
      const h = random.range(3, 8);
      pc.fillRect(random.range(0, PLANET.radius * 2 - w), random.range(0, PLANET.radius * 2), w, h);
    }
    // Round mask: keep only the disc, then a lit rim all the way around so the
    // disc reads against black from any side. The mask fill must be opaque:
    // destination-in multiplies by the source alpha, and the swirl loop leaves a
    // translucent fillStyle behind.
    pc.fillStyle = '#ffffff';
    pc.globalCompositeOperation = 'destination-in';
    pc.beginPath();
    pc.arc(PR, PR, PR, 0, Math.PI * 2);
    pc.fill();
    pc.globalCompositeOperation = 'source-over';
    pc.strokeStyle = PALETTE.planetRim;
    pc.lineWidth = 5;
    pc.beginPath();
    pc.arc(PR, PR, PR - 3, 0, Math.PI * 2);
    pc.stroke();
    // A light night-side shade on the upper left only — the lower right, the side
    // the cover frame sees, stays in full light.
    pc.fillStyle = 'rgba(10, 8, 30, 0.18)';
    pc.beginPath();
    pc.arc(PR - 70, PR - 70, PR, 0, Math.PI * 2);
    pc.fill();
    // Re-mask after the shade, with an opaque fill again.
    pc.fillStyle = '#ffffff';
    pc.globalCompositeOperation = 'destination-in';
    pc.beginPath();
    pc.arc(PR, PR, PR, 0, Math.PI * 2);
    pc.fill();
    pc.globalCompositeOperation = 'source-over';
  }

  // A small cratered moon.
  const moonCanvas = document.createElement('canvas');
  moonCanvas.width = MOON.radius * 2;
  moonCanvas.height = MOON.radius * 2;
  {
    const mc = moonCanvas.getContext('2d');
    mc.fillStyle = '#8a8496';
    mc.beginPath();
    mc.arc(MOON.radius, MOON.radius, MOON.radius, 0, Math.PI * 2);
    mc.fill();
    mc.fillStyle = '#5a5468';
    for (let i = 0; i < 12; i += 1) {
      const a = random.range(0, Math.PI * 2);
      const d = random.range(0, MOON.radius * 0.6);
      mc.beginPath();
      mc.arc(MOON.radius + Math.cos(a) * d, MOON.radius + Math.sin(a) * d, random.range(5, 14), 0, Math.PI * 2);
      mc.fill();
    }
    mc.fillStyle = '#b8b2c4';
    mc.beginPath();
    mc.arc(MOON.radius - 14, MOON.radius - 14, 10, 0, Math.PI * 2);
    mc.fill();
    mc.strokeStyle = '#d8d2e4';
    mc.lineWidth = 3;
    mc.beginPath();
    mc.arc(MOON.radius, MOON.radius, MOON.radius - 2, Math.PI * 0.8, Math.PI * 1.7);
    mc.stroke();
    mc.fillStyle = 'rgba(10, 8, 30, 0.25)';
    mc.beginPath();
    mc.arc(MOON.radius + 30, MOON.radius + 30, MOON.radius, 0, Math.PI * 2);
    mc.fill();
    // Re-mask with an opaque fill: destination-in multiplies by source alpha.
    mc.fillStyle = '#ffffff';
    mc.globalCompositeOperation = 'destination-in';
    mc.beginPath();
    mc.arc(MOON.radius, MOON.radius, MOON.radius, 0, Math.PI * 2);
    mc.fill();
    mc.globalCompositeOperation = 'source-over';
  }

  const nebulae = [];
  const nebulaSpecs = [
    { x: 350, y: 1000, colors: [PALETTE.nebulaPink, '#7a2a55'], scale: 1.0 },
    { x: 2800, y: 400, colors: [PALETTE.nebulaTeal, '#144a5e'], scale: 1.1 },
    { x: 2400, y: 2000, colors: [PALETTE.nebulaOrange, '#7a3a1a'], scale: 1.1 },
    { x: 1000, y: 2100, colors: ['#5a3a8c', '#2e1a55'], scale: 1.0 },
    { x: 3200, y: 1500, colors: ['#3a6a8c', '#1a2a55'], scale: 1.0 },
    { x: 1400, y: 200, colors: ['#6a3a9c', '#3a1a6a'], scale: 1.0 },
    { x: 2000, y: 900, colors: [PALETTE.nebulaTeal, '#0f3a4a'], scale: 0.9 },
  ];
  for (const spec of nebulaSpecs) {
    const c = document.createElement('canvas');
    c.width = 520;
    c.height = 360;
    const nctx = c.getContext('2d');
    for (let i = 0; i < 14; i += 1) {
      blob(nctx, 260 + random.range(-140, 140), 180 + random.range(-90, 90), random.range(50, 110), spec.colors[i % 2], random);
    }
    nebulae.push({ canvas: c, x: spec.x, y: spec.y, scale: spec.scale });
  }

  // --- Parallax starfield: three layers, each star fixed by the seed. ---
  const stars = [];
  for (let i = 0; i < 420; i += 1) {
    stars.push({
      x: random.range(0, VIEW.width), y: random.range(0, VIEW.height),
      layer: random.pick([0.12, 0.3, 0.55]),
      size: random.pick([1, 2, 2]),
      color: random.pick(['#ffffff', '#cfe4ff', '#ffe9b8', '#9fd8ff']),
      tw: random.range(0, Math.PI * 2),
    });
  }
  // Dust motes drift through the field.
  const motes = [];
  for (let i = 0; i < 60; i += 1) {
    motes.push({ x: random.range(0, WORLD.width), y: random.range(0, WORLD.height), s: random.range(0.4, 1) });
  }

  function pxText(text, x, y, color, size, align) {
    b.font = `bold ${size}px "Courier New", monospace`;
    b.textAlign = align ?? 'left';
    b.textBaseline = 'top';
    b.fillStyle = color;
    b.fillText(text, x, y);
  }

  function bar(x, y, w, h, frac, color, bg) {
    b.fillStyle = bg ?? '#101418';
    b.fillRect(x, y, w, h);
    b.fillStyle = color;
    b.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, frac))), h - 2);
    b.strokeStyle = '#00000088';
    b.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  function panel(x, y, w, h) {
    b.fillStyle = PALETTE.hudPanel;
    b.fillRect(x, y, w, h);
    b.strokeStyle = PALETTE.hudBorder;
    b.lineWidth = 1;
    b.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  /** Lock-on corner brackets around a point, clip-2 HUD language. */
  function brackets(cx, cy, r, color) {
    const l = 7;
    b.strokeStyle = color;
    b.lineWidth = 2;
    b.beginPath();
    b.moveTo(cx - r, cy - r + l); b.lineTo(cx - r, cy - r); b.lineTo(cx - r + l, cy - r);
    b.moveTo(cx + r - l, cy - r); b.lineTo(cx + r, cy - r); b.lineTo(cx + r, cy - r + l);
    b.moveTo(cx + r, cy + r - l); b.lineTo(cx + r, cy + r); b.lineTo(cx + r - l, cy + r);
    b.moveTo(cx - r + l, cy + r); b.lineTo(cx - r, cy + r); b.lineTo(cx - r, cy + r - l);
    b.stroke();
  }

  function drawStation(state, camX, camY) {
    const t = state.time;
    const rot = t * 0.02;
    const cx = STATION.x - camX;
    const cy = STATION.y - camY;
    const R = STATION.radius;
    b.save();
    b.translate(cx, cy);
    b.rotate(rot);
    // Ring body: two arcs that leave the broken gap open, with a lit top edge
    // and a dark bottom edge so the band reads as metal, not a flat slab.
    b.strokeStyle = PALETTE.ringMetal;
    b.lineWidth = 26;
    b.beginPath();
    b.arc(0, 0, R, GAP_END, GAP_START + Math.PI * 2);
    b.stroke();
    b.strokeStyle = PALETTE.ringLight;
    b.lineWidth = 5;
    b.beginPath();
    b.arc(0, 0, R - 11, GAP_END, GAP_START + Math.PI * 2);
    b.stroke();
    b.strokeStyle = '#1e222c';
    b.lineWidth = 5;
    b.beginPath();
    b.arc(0, 0, R + 11, GAP_END, GAP_START + Math.PI * 2);
    b.stroke();
    // The broken gap: a thin dark scar, not a slab.
    b.strokeStyle = '#14161d';
    b.lineWidth = 8;
    b.beginPath();
    b.arc(0, 0, R, GAP_START, GAP_END);
    b.stroke();
    // Greebles along the ring: lit windows, panels, antennae, beacons.
    for (let i = 0; i < 64; i += 1) {
      const a = (i / 64) * Math.PI * 2;
      if (a > GAP_START && a < GAP_END) continue;
      const x = Math.cos(a) * R;
      const y = Math.sin(a) * R;
      if (i % 2 === 0) {
        b.fillStyle = (i % 8 === 0 && Math.sin(t * 2 + i) > 0) ? PALETTE.window : '#3a4a52';
        b.fillRect(x - 3, y - 3, 6, 6);
      } else {
        b.fillStyle = i % 4 === 1 ? PALETTE.ringLight : PALETTE.ringDark;
        b.fillRect(x - 4, y - 2, 8, 4);
      }
      if (i % 8 === 0) {
        b.strokeStyle = PALETTE.ringLight;
        b.lineWidth = 2;
        b.beginPath();
        b.moveTo(x, y);
        b.lineTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18);
        b.stroke();
      }
      if (i % 16 === 0) {
        const blink = Math.sin(t * 3 + i) > 0;
        b.fillStyle = blink ? PALETTE.beacon : '#5a1a1a';
        b.fillRect(x - 2, y - 2, 5, 5);
      }
    }
    // Broken section: jagged hull plates drifting in the gap.
    b.fillStyle = PALETTE.ringDark;
    for (let i = 0; i < 5; i += 1) {
      const a = GAP_START + ((i + 0.5) / 5) * (GAP_END - GAP_START);
      const rr = R + Math.sin(i * 2.1 + t * 0.1) * 14;
      b.save();
      b.translate(Math.cos(a) * rr, Math.sin(a) * rr);
      b.rotate(a + 0.4 * i);
      b.fillRect(-9, -4, 18, 8);
      b.restore();
    }
    // Hub + spokes.
    b.fillStyle = PALETTE.ringLight;
    b.beginPath();
    b.arc(0, 0, 58, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = PALETTE.ringDark;
    b.beginPath();
    b.arc(0, 0, 44, 0, Math.PI * 2);
    b.fill();
    b.fillStyle = PALETTE.window;
    b.beginPath();
    b.arc(0, 0, 10, 0, Math.PI * 2);
    b.fill();
    b.strokeStyle = PALETTE.ringMetal;
    b.lineWidth = 10;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.39;
      b.beginPath();
      b.moveTo(Math.cos(a) * 48, Math.sin(a) * 48);
      b.lineTo(Math.cos(a) * (R - 12), Math.sin(a) * (R - 12));
      b.stroke();
    }
    // Docking arms with hazard-striped tips.
    for (let i = 0; i < 3; i += 1) {
      const a = -Math.PI / 2 + (i - 1) * 0.9;
      const x1 = Math.cos(a) * (R + 10);
      const y1 = Math.sin(a) * (R + 10);
      const x2 = Math.cos(a) * (R + 64);
      const y2 = Math.sin(a) * (R + 64);
      b.strokeStyle = PALETTE.ringLight;
      b.lineWidth = 8;
      b.beginPath();
      b.moveTo(x1, y1);
      b.lineTo(x2, y2);
      b.stroke();
      for (let s = 0; s < 3; s += 1) {
        b.fillStyle = s % 2 === 0 ? PALETTE.hazard : '#111111';
        b.save();
        b.translate(x2 - Math.cos(a) * 6 * s, y2 - Math.sin(a) * 6 * s);
        b.rotate(a);
        b.fillRect(-3, -5, 6, 10);
        b.restore();
      }
    }
    b.restore();
    // Bay pad: the top arm's lit landing zone (drawn unrotated, at the fixed bay point).
    const bay = bayPoint();
    const bx = bay.x - camX;
    const by = bay.y - camY;
    const pulse = 0.6 + 0.4 * Math.sin(t * 3);
    b.strokeStyle = `rgba(125, 255, 138, ${pulse})`;
    b.lineWidth = 2;
    b.beginPath();
    b.arc(bx, by, 26, 0, Math.PI * 2);
    b.stroke();
    b.fillStyle = PALETTE.hudGreen;
    pxText('BAY', bx - 8, by - 34, PALETTE.hudGreen, 8, 'left');
  }

  /** Each wreck has its own silhouette, so the field reads as six different places. */
  function drawWreck(w, camX, camY, t, isTarget) {
    const x = w.x - camX;
    const y = w.y - camY;
    if (x < -80 || x > VIEW.width + 80 || y < -80 || y > VIEW.height + 80) return;
    const blink = Math.sin(t * 2.4 + w.index) > 0;
    b.save();
    b.translate(x, y);
    b.rotate(0.3 * w.index);
    switch (w.index) {
      case 0: // reactor core: ring + glowing heart
        b.fillStyle = '#4a4a58';
        b.beginPath(); b.arc(0, 0, 16, 0, Math.PI * 2); b.fill();
        b.fillStyle = '#ff9a2e';
        b.beginPath(); b.arc(0, 0, 8, 0, Math.PI * 2); b.fill();
        b.fillStyle = '#fff2a8';
        b.beginPath(); b.arc(0, 0, 4, 0, Math.PI * 2); b.fill();
        break;
      case 1: // manifest fragment: torn plate + antenna
        b.fillStyle = '#7a6a55';
        b.fillRect(-12, -7, 24, 14);
        b.fillStyle = '#2e3440';
        b.fillRect(-12, -7, 24, 4);
        b.strokeStyle = '#8b95a6';
        b.lineWidth = 2;
        b.beginPath(); b.moveTo(8, -7); b.lineTo(16, -20); b.stroke();
        break;
      case 2: // nav core: dish
        b.fillStyle = '#5a6270';
        b.beginPath(); b.arc(0, 0, 13, 0, Math.PI); b.fill();
        b.fillStyle = '#8b95a6';
        b.fillRect(-2, 0, 4, 10);
        b.fillStyle = '#cfe4ff';
        b.fillRect(-8, -12, 16, 3);
        break;
      case 3: // seed vault: green dome
        b.fillStyle = '#2e5a44';
        b.beginPath(); b.arc(0, 2, 13, Math.PI, 0); b.fill();
        b.fillRect(-13, 2, 26, 6);
        b.fillStyle = '#7dff8a';
        b.fillRect(-8, -6, 4, 4); b.fillRect(2, -9, 4, 4); b.fillRect(8, -4, 3, 3);
        break;
      case 4: // captain's log: cylinder
        b.fillStyle = '#8a5a2e';
        b.fillRect(-6, -14, 12, 28);
        b.fillStyle = '#d9a05b';
        b.fillRect(-6, -14, 12, 5);
        b.fillStyle = '#e8f2e4';
        b.fillRect(-4, -4, 8, 8);
        break;
      default: // fusion coil: stacked torus
        for (let i = 0; i < 3; i += 1) {
          b.strokeStyle = i === 1 ? '#7df9ff' : '#5a6270';
          b.lineWidth = 4;
          b.beginPath(); b.arc(0, (i - 1) * 8, 10 - i * 2, 0, Math.PI * 2); b.stroke();
        }
        break;
    }
    b.restore();
    if (blink && !w.recovered) {
      b.fillStyle = '#ff4d4d';
      b.fillRect(x - 2, y - 24, 4, 4);
    }
    // The lock-on already names the target wreck above it; don't double the text.
    if (w.scanned && !w.recovered && !isTarget) {
      pxText(w.name.toUpperCase(), x, y + 22, '#cfe4ff', 7, 'center');
      pxText(`${w.value} CR`, x, y + 31, PALETTE.spark, 7, 'center');
    }
  }

  function drawTug(state, camX, camY) {
    const s = state.ship;
    const x = s.x - camX;
    const y = s.y - camY;
    const speed = Math.hypot(s.vx, s.vy);
    // I-frames: the tug blinks while it cannot be hurt again.
    if (s.invincible > 0 && Math.floor(state.time * 12) % 2 === 0) return;
    b.save();
    b.translate(x, y);
    b.rotate(s.angle);
    // Squash & stretch along the direction of motion: fast = stretched.
    const stretch = 1 + Math.min(0.25, speed * 0.0006);
    b.scale(stretch, 1 / Math.sqrt(stretch));
    // Afterburner flame, flickering with time (clip 2's big orange flame).
    if (s.thrusting) {
      const fl = 12 + Math.sin(state.time * 31) * 4 + (state.upgrades.thrusters ? 5 : 0);
      b.fillStyle = '#ff6a1e';
      b.beginPath();
      b.moveTo(-13, -4); b.lineTo(-13 - fl, 0); b.lineTo(-13, 4);
      b.closePath(); b.fill();
      b.fillStyle = '#ffd23a';
      b.beginPath();
      b.moveTo(-13, -2); b.lineTo(-13 - fl * 0.6, 0); b.lineTo(-13, 2);
      b.closePath(); b.fill();
    }
    // Hull: chunky tug with claw arms and a cyan cockpit.
    b.fillStyle = PALETTE.tugHull;
    b.beginPath();
    b.moveTo(15, 0); b.lineTo(8, -7); b.lineTo(-8, -8); b.lineTo(-13, -4);
    b.lineTo(-13, 4); b.lineTo(-8, 8); b.lineTo(8, 7);
    b.closePath(); b.fill();
    b.fillStyle = PALETTE.tugAccent;
    b.fillRect(-8, -8, 16, 3);
    b.fillRect(-8, 5, 16, 3);
    b.fillStyle = '#7df9ff';
    b.fillRect(6, -3, 6, 6);
    // Claw arms forward.
    b.strokeStyle = PALETTE.tugDark;
    b.lineWidth = 3;
    b.beginPath();
    b.moveTo(10, -6); b.lineTo(19, -10); b.lineTo(23, -6);
    b.moveTo(10, 6); b.lineTo(19, 10); b.lineTo(23, 6);
    b.stroke();
    // Cargo slung underneath when hauling.
    if (s.cargo >= 0) {
      b.fillStyle = PALETTE.spark;
      b.fillRect(-16, 10, 10, 8);
      b.strokeStyle = PALETTE.tugDark;
      b.lineWidth = 1;
      b.strokeRect(-16.5, 9.5, 11, 9);
    }
    b.restore();
  }

  function drawBeam(state, camX, camY) {
    const s = state.ship;
    if (s.cutTarget < 0) return;
    const w = state.wrecks[s.cutTarget];
    if (!w || w.recovered) return;
    const x1 = s.x - camX + Math.cos(s.angle) * 20;
    const y1 = s.y - camY + Math.sin(s.angle) * 20;
    const x2 = w.x - camX;
    const y2 = w.y - camY;
    const t = state.time;
    // Jagged beam: three lines, a bright core and a wide glow.
    b.strokeStyle = 'rgba(125, 249, 255, 0.25)';
    b.lineWidth = 7;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    b.strokeStyle = PALETTE.beam;
    b.lineWidth = 2;
    b.beginPath();
    b.moveTo(x1, y1);
    for (let i = 1; i < 5; i += 1) {
      const f = i / 5;
      b.lineTo(x1 + (x2 - x1) * f + Math.sin(t * 40 + i * 3) * 3, y1 + (y2 - y1) * f + Math.cos(t * 37 + i * 2) * 3);
    }
    b.stroke();
    b.strokeStyle = PALETTE.beamCore;
    b.lineWidth = 1;
    b.beginPath(); b.moveTo(x1, y1); b.lineTo(x2, y2); b.stroke();
    // Impact glow + cut progress ring.
    b.fillStyle = 'rgba(234, 255, 255, 0.85)';
    b.beginPath(); b.arc(x2, y2, 4 + Math.sin(t * 20) * 1.5, 0, Math.PI * 2); b.fill();
    b.strokeStyle = PALETTE.spark;
    b.lineWidth = 3;
    b.beginPath();
    b.arc(x2, y2, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * s.cutProgress);
    b.stroke();
    // Cut percentage sits to the side, clear of the lock-on readout above.
    pxText(`${Math.floor(s.cutProgress * 100)}%`, x2 + 30, y2 - 4, PALETTE.spark, 8, 'left');
  }

  function drawRadar(state) {
    const rx = 8;
    const ry = 312;
    const rw = 96;
    const rh = 40;
    panel(rx, ry, rw, rh);
    const sx = rw / WORLD.width;
    const sy = rh / WORLD.height;
    const cx = rx + (STATION.x * sx);
    const cy = ry + (STATION.y * sy);
    b.strokeStyle = '#5a6270';
    b.lineWidth = 1;
    b.beginPath();
    b.arc(cx, cy, STATION.radius * sx, 0, Math.PI * 2);
    b.stroke();
    b.fillStyle = '#d9a05b';
    b.fillRect(rx + PLANET.x * sx - 2, ry + PLANET.y * sy - 2, 5, 5);
    for (const w of state.wrecks) {
      if (w.recovered) continue;
      b.fillStyle = w.scanned ? PALETTE.hudGreen : '#8b95a6';
      b.fillRect(rx + w.x * sx - 1, ry + w.y * sy - 1, 3, 3);
    }
    const bay = bayPoint();
    b.fillStyle = PALETTE.hudGreen;
    b.fillRect(rx + bay.x * sx - 1, ry + bay.y * sy - 1, 3, 3);
    const s = state.ship;
    b.fillStyle = '#ffffff';
    b.beginPath();
    b.moveTo(rx + s.x * sx + 4, ry + s.y * sy);
    b.lineTo(rx + s.x * sx - 3, ry + s.y * sy - 3);
    b.lineTo(rx + s.x * sx - 3, ry + s.y * sy + 3);
    b.closePath();
    b.fill();
    if (state.nav) {
      b.strokeStyle = PALETTE.hudGreen;
      b.setLineDash([2, 2]);
      b.beginPath();
      b.moveTo(rx + s.x * sx, ry + s.y * sy);
      b.lineTo(rx + state.nav.x * sx, ry + state.nav.y * sy);
      b.stroke();
      b.setLineDash([]);
    }
  }

  function drawHud(state, screen, best) {
    const s = state.ship;
    // Top bar, opaque enough to read over the planet.
    b.fillStyle = 'rgba(6, 10, 16, 0.92)';
    b.fillRect(0, 0, VIEW.width, 22);
    pxText('KESTREL SALVAGE // HALCYON RING', 8, 7, PALETTE.text, 9, 'left');
    pxText(`CR ${state.credits.toLocaleString('en-US')}`, 640 - 8, 7, PALETTE.spark, 9, 'right');
    // Objective line, changes with the loop's state, on its own dark strip.
    let objective = 'SCAN A WRECK  [Q]  —  CUT IT FREE  [HOLD SPACE]  —  HAUL IT TO THE BAY';
    if (s.cargo >= 0) objective = 'CARGO SECURED — HAUL IT TO THE BAY  ▲';
    else if (s.cutTarget >= 0) objective = 'CUTTING — HOLD SPACE';
    else if (state.target >= 0 && !state.wrecks[state.target].recovered) objective = `LOCKED: ${state.wrecks[state.target].name.toUpperCase()} — FLY TO IT`;
    b.fillStyle = 'rgba(6, 10, 16, 0.85)';
    b.fillRect(0, 24, VIEW.width, 12);
    pxText(objective, 320, 26, PALETTE.hudGreen, 8, 'center');

    // Salvage log, left.
    panel(8, 40, 210, 82);
    pxText('SALVAGE LOG', 14, 45, PALETTE.hudGreen, 8, 'left');
    state.log.slice(-4).forEach((line, i) => {
      pxText(line.length > 44 ? line.slice(0, 44) : line, 14, 58 + i * 13, PALETTE.text, 7, 'left');
    });

    // Manifest, right.
    panel(436, 40, 196, 96);
    pxText(`MANIFEST  ${state.manifest}/6`, 442, 45, PALETTE.hudGreen, 8, 'left');
    WRECKS.forEach((w, i) => {
      const done = state.wrecks[i] && state.wrecks[i].recovered;
      const scanned = state.wrecks[i] && state.wrecks[i].scanned;
      pxText(`${done ? '[x]' : scanned ? '[>]' : '[ ]'} ${w.name}`, 442, 58 + i * 12, done ? PALETTE.hudGreen : scanned ? '#cfe4ff' : PALETTE.hudDim, 7, 'left');
    });

    // Bottom instrument strip: radar, READY buttons, gauges (clip 2's cockpit panel).
    b.fillStyle = 'rgba(6, 10, 16, 0.85)';
    b.fillRect(0, 308, VIEW.width, 52);
    b.fillStyle = '#2e3440';
    b.fillRect(0, 308, VIEW.width, 2);
    drawRadar(state);
    // READY buttons, centre.
    const scanReady = state.scanCooldown <= 0;
    const cutReady = s.cutTarget >= 0 && s.cargo < 0;
    panel(232, 318, 82, 34);
    pxText('SCAN', 273, 322, scanReady ? PALETTE.hudGreen : PALETTE.hudDim, 8, 'center');
    pxText(scanReady ? '[Q] READY' : '...', 273, 335, scanReady ? PALETTE.hudGreen : PALETTE.hudDim, 7, 'center');
    panel(322, 318, 82, 34);
    pxText('CUT BEAM', 363, 322, cutReady ? PALETTE.beam : PALETTE.hudDim, 8, 'center');
    pxText(cutReady ? '[SPACE] READY' : 'NO TARGET', 363, 335, cutReady ? PALETTE.beam : PALETTE.hudDim, 7, 'center');
    // Gauges, right.
    pxText('FUEL', 428, 316, PALETTE.hudDim, 7, 'left');
    bar(428, 326, 90, 8, s.fuel / (state.upgrades.tank ? SHIP.fuelMax + 50 : SHIP.fuelMax), s.fuel < 25 ? '#ff5a3c' : PALETTE.hudGreen);
    pxText('HULL', 428, 338, PALETTE.hudDim, 7, 'left');
    bar(428, 348, 90, 8, s.hull / SHIP.hullMax, s.hull < 30 ? '#ff5a3c' : PALETTE.hudGreen);
    const speed = Math.round(Math.hypot(s.vx, s.vy));
    pxText(`VEL ${speed}`, 528, 316, PALETTE.hudGreen, 8, 'left');
    const mins = Math.floor(state.elapsed / 60);
    const secs = Math.floor(state.elapsed % 60).toString().padStart(2, '0');
    pxText(`TIME ${mins}:${secs}`, 528, 330, PALETTE.hudGreen, 8, 'left');
    pxText(`CARGO ${s.cargo >= 0 ? '1/1' : '0/1'}`, 528, 344, s.cargo >= 0 ? PALETTE.spark : PALETTE.hudDim, 7, 'left');
    // Upgrade hints near the bay.
    const bay = bayPoint();
    if (Math.hypot(bay.x - s.x, bay.y - s.y) < 220) {
      panel(160, 140, 320, 52);
      pxText('AT THE BAY — UPGRADES', 170, 146, PALETTE.hudGreen, 8, 'left');
      pxText('[1] BEAM MK II 150cr   [2] FUEL TANK 120cr   [3] THRUSTERS 180cr', 170, 160, PALETTE.text, 7, 'left');
      pxText('FUEL REFILLS HERE — DEPOSIT CARGO TO EARN', 170, 174, PALETTE.hudDim, 7, 'left');
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) return;
    if (best > 0) pxText(`BEST ${best} CR`, 640 - 8, 300, PALETTE.hudDim, 7, 'right');
  }

  function drawLockOn(state, camX, camY) {
    if (state.target < 0) return;
    const w = state.wrecks[state.target];
    if (!w || w.recovered) return;
    const s = state.ship;
    const x = w.x - camX;
    const y = w.y - camY;
    if (x < -40 || x > VIEW.width + 40 || y < -40 || y > VIEW.height + 40) return;
    brackets(x, y, 24, PALETTE.hudGreen);
    const d = Math.round(Math.hypot(w.x - s.x, w.y - s.y));
    pxText(`${w.name.toUpperCase()}`, x, y - 48, PALETTE.hudGreen, 8, 'center');
    pxText(`${d} m`, x, y - 36, PALETTE.hudGreen, 8, 'center');
  }

  function drawScreens(state, screen, best) {
    if (screen === SCREEN_TITLE) {
      b.fillStyle = 'rgba(4, 6, 14, 0.55)';
      b.fillRect(0, 0, VIEW.width, VIEW.height);
      pxText('KESTREL SALVAGE', 320, 84, PALETTE.text, 30, 'center');
      pxText('A SALVAGE TUG ON THE DERELICT HALCYON RING', 320, 122, PALETTE.hudGreen, 10, 'center');
      pxText('SCAN THE WRECKS — CUT THEM FREE — HAUL THEM HOME', 320, 148, PALETTE.text, 9, 'center');
      pxText('WASD / ARROWS  FLY      Q  SCAN      HOLD SPACE  CUT', 320, 178, '#cfe4ff', 9, 'center');
      pxText('CLICK TO SET A NAV MARKER      1 / 2 / 3  UPGRADES AT THE BAY', 320, 194, '#cfe4ff', 9, 'center');
      pxText('FINISH THE 6-FIND MANIFEST BEFORE YOUR HULL GIVES OUT', 320, 210, PALETTE.hudDim, 8, 'center');
      const blink = Math.sin(state.time * 4) > -0.2;
      if (blink) pxText('PRESS SPACE OR CLICK TO LAUNCH', 320, 250, PALETTE.spark, 11, 'center');
      if (best > 0) pxText(`BEST HAUL: ${best} CR`, 320, 276, PALETTE.hudDim, 8, 'center');
    } else if (screen === SCREEN_PAUSED) {
      b.fillStyle = 'rgba(4, 6, 14, 0.6)';
      b.fillRect(0, 0, VIEW.width, VIEW.height);
      pxText('PAUSED', 320, 160, PALETTE.text, 22, 'center');
      pxText('PRESS P TO KEEP FLYING', 320, 196, PALETTE.hudDim, 9, 'center');
    } else if (screen === SCREEN_WIN) {
      b.fillStyle = 'rgba(4, 10, 6, 0.72)';
      b.fillRect(0, 0, VIEW.width, VIEW.height);
      pxText('MANIFEST COMPLETE', 320, 110, PALETTE.hudGreen, 24, 'center');
      pxText('EVERY WRECK OF THE HALCYON RING IS HOME', 320, 148, PALETTE.text, 10, 'center');
      pxText(`TOTAL HAUL: ${state.credits} CR`, 320, 178, PALETTE.spark, 14, 'center');
      const mins = Math.floor(state.elapsed / 60);
      const secs = Math.floor(state.elapsed % 60).toString().padStart(2, '0');
      pxText(`TIME ${mins}:${secs}    HULL ${Math.round(state.ship.hull)}%`, 320, 202, PALETTE.text, 9, 'center');
      pxText('PRESS R TO FLY AGAIN', 320, 236, PALETTE.hudGreen, 10, 'center');
    } else if (screen === SCREEN_OVER) {
      b.fillStyle = 'rgba(14, 4, 4, 0.72)';
      b.fillRect(0, 0, VIEW.width, VIEW.height);
      pxText('TUG LOST', 320, 130, '#ff5a3c', 24, 'center');
      pxText('THE RING KEEPS ITS WRECKS — FOR NOW', 320, 168, PALETTE.text, 10, 'center');
      pxText(`HAUL KEPT: ${state.credits} CR   MANIFEST ${state.manifest}/6`, 320, 196, PALETTE.spark, 10, 'center');
      pxText('PRESS R TO FLY AGAIN', 320, 230, PALETTE.hudGreen, 10, 'center');
    }
  }

  function draw(state, screen, best) {
    const cam = state.camera;
    // Trauma-driven screen shake: smooth noise, amplitude is trauma squared.
    const shake = cam.trauma * cam.trauma * 9;
    const shX = shake * Math.sin(state.time * 47.3);
    const shY = shake * Math.sin(state.time * 39.7 + 1.3);
    const camX = cam.x - VIEW.width / 2 + shX;
    const camY = cam.y - VIEW.height / 2 + shY;

    b.fillStyle = PALETTE.space;
    b.fillRect(0, 0, VIEW.width, VIEW.height);
    // Parallax starfield.
    for (const st of stars) {
      const tw = 0.55 + 0.45 * Math.sin(state.time * 2 + st.tw);
      const sx = (((st.x - camX * st.layer) % VIEW.width) + VIEW.width) % VIEW.width;
      const sy = (((st.y - camY * st.layer) % VIEW.height) + VIEW.height) % VIEW.height;
      b.globalAlpha = tw;
      b.fillStyle = st.color;
      b.fillRect(Math.floor(sx), Math.floor(sy), st.size, st.size);
    }
    b.globalAlpha = 1;
    // Nebula clouds, world-anchored (the stars carry the parallax), kept
    // translucent so they stay clouds.
    for (const n of nebulae) {
      const nx = n.x - camX;
      const ny = n.y - camY;
      b.globalAlpha = 0.5;
      b.drawImage(n.canvas, nx - 260 * n.scale, ny - 180 * n.scale, 520 * n.scale, 360 * n.scale);
    }
    b.globalAlpha = 1;
    // The looming planet, world-anchored, and its small moon.
    b.drawImage(planetCanvas, PLANET.x - PLANET.radius - camX, PLANET.y - PLANET.radius - camY);
    b.drawImage(moonCanvas, MOON.x - MOON.radius - camX, MOON.y - MOON.radius - camY);
    // Dust motes.
    b.fillStyle = 'rgba(200, 220, 255, 0.5)';
    for (const m of motes) {
      const mx = m.x - camX;
      const my = m.y - camY;
      if (mx < 0 || mx > VIEW.width || my < 0 || my > VIEW.height) continue;
      b.fillRect(Math.floor(mx), Math.floor(my), 1, 1);
    }
    drawStation(state, camX, camY);
    for (const w of state.wrecks) {
      if (!w.recovered) drawWreck(w, camX, camY, state.time, w.index === state.target);
    }
    // Debris field.
    for (const d of state.debris) {
      const x = d.x - camX;
      const y = d.y - camY;
      if (x < -30 || x > VIEW.width + 30 || y < -30 || y > VIEW.height + 30) continue;
      b.save();
      b.translate(x, y);
      b.rotate(d.angle);
      b.fillStyle = d.color;
      b.beginPath();
      b.moveTo(d.shape[0][0], d.shape[0][1]);
      for (let i = 1; i < d.shape.length; i += 1) b.lineTo(d.shape[i][0], d.shape[i][1]);
      b.closePath();
      b.fill();
      b.restore();
    }
    // Nav marker: dashed line + diamond + distance. Skipped when the marker is
    // right on top of the tug (it is the scan target, which has its own readout).
    const navD = state.nav ? Math.hypot(state.nav.x - state.ship.x, state.nav.y - state.ship.y) : Infinity;
    if (state.nav && screen === SCREEN_PLAY && navD > 120) {
      const s = state.ship;
      const nx = state.nav.x - camX;
      const ny = state.nav.y - camY;
      b.strokeStyle = PALETTE.hudGreen;
      b.setLineDash([4, 4]);
      b.beginPath();
      b.moveTo(s.x - camX, s.y - camY);
      b.lineTo(nx, ny);
      b.stroke();
      b.setLineDash([]);
      b.save();
      b.translate(nx, ny);
      b.rotate(Math.PI / 4);
      b.fillStyle = PALETTE.hudGreen;
      b.fillRect(-4, -4, 8, 8);
      b.restore();
      const d = Math.round(Math.hypot(state.nav.x - s.x, state.nav.y - s.y));
      pxText(`${d} m`, nx, ny - 16, PALETTE.hudGreen, 7, 'center');
    }
    // Scan ping ring.
    if (state.ping) {
      b.strokeStyle = `rgba(125, 255, 138, ${Math.max(0, state.ping.life)})`;
      b.lineWidth = 2;
      b.beginPath();
      b.arc(state.ping.x - camX, state.ping.y - camY, state.ping.r, 0, Math.PI * 2);
      b.stroke();
    }
    drawBeam(state, camX, camY);
    drawTug(state, camX, camY);
    // Particles.
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      b.globalAlpha = a;
      b.fillStyle = p.color;
      b.fillRect(Math.floor(p.x - camX - p.size / 2), Math.floor(p.y - camY - p.size / 2), p.size, p.size);
    }
    b.globalAlpha = 1;
    // Floaters.
    for (const f of state.floaters) {
      b.globalAlpha = Math.min(1, f.life);
      pxText(f.text, f.x - camX, f.y - camY, f.color, 8, 'center');
    }
    b.globalAlpha = 1;
    drawLockOn(state, camX, camY);
    drawHud(state, screen, best);
    drawScreens(state, screen, best);
    // Scale the pixel buffer 2x onto the real canvas, smoothing off.
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(buffer, 0, 0, canvas.width, canvas.height);
  }

  return { draw };
}
