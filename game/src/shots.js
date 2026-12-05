// The screenshot scenes behind ?shot=cover|salvage|progress. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot (turn toward the
// target, thrust when lined up, brake on approach, hold the beam in range, haul to
// the bay and deposit), and stops the moment the scene it wants is true — so every
// frame is what a short game really looks like and the same seed always gives the
// same frame. The cover also frames its camera by hand: the tug cutting the reactor
// wreck with the planet at top-left and the ring's arc at bottom-right.
import { STATION, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

function angleTo(state, x, y) {
  return Math.atan2(y - state.ship.y, x - state.ship.x);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Steer toward a point: turn toward it, thrust only while the closing speed is
 * below what the leg wants (fast when far, slow when close, so the tug settles
 * instead of overshooting and burning fuel in circles), brake when too fast.
 */
function steerTo(state, x, y, arrive) {
  const s = state.ship;
  const d = Math.hypot(x - s.x, y - s.y);
  const want = angleTo(state, x, y);
  const diff = angleDiff(want, s.angle);
  // Velocity toward the target: negative when the tug is moving away from it.
  const closing = s.vx * Math.cos(want) + s.vy * Math.sin(want);
  const desired = arrive ? Math.min(280, Math.max(60, d * 0.9)) : 280;
  return {
    turn: diff > 0.15 ? 1 : diff < -0.15 ? -1 : 0,
    thrust: Math.abs(diff) < 0.5 && closing < desired,
    brake: closing > desired + 40,
    cut: false, scan: false, upgrade: null, click: false, mouseX: 0, mouseY: 0,
  };
}

/**
 * Route around the ring: if the straight line from the tug to the target passes
 * within the ring's band (plus a margin for the tug's turning bulge), steer
 * first to a waypoint outside the ring on the far side of the leg's midpoint,
 * then to the target. The trigger is the band itself: a wreck that sits just
 * outside the ring, like the reactor core, must still be reachable directly —
 * a waypoint that can never be passed strands the tug in a loop around it.
 */
function routeTo(state, tx, ty) {
  const cx = STATION.x;
  const cy = STATION.y;
  const dx = tx - state.ship.x;
  const dy = ty - state.ship.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return { x: tx, y: ty };
  let t = ((cx - state.ship.x) * dx + (cy - state.ship.y) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const px = state.ship.x + dx * t;
  const py = state.ship.y + dy * t;
  if (Math.hypot(px - cx, py - cy) < STATION.radius + 60) {
    const midA = Math.atan2((state.ship.y + ty) / 2 - cy, (state.ship.x + tx) / 2 - cx);
    return { x: cx + Math.cos(midA) * (STATION.radius + 200), y: cy + Math.sin(midA) * (STATION.radius + 200) };
  }
  return { x: tx, y: ty };
}

/**
 * One autopilot step: scan when there is no target, cut when in reach, haul to the
 * bay when carrying, deposit there. When it has nothing to do it waits by the bay,
 * never by the station's centre (flying there crosses the ring).
 */
function pilot(world) {
  const state = world.state;
  const s = state.ship;
  const bay = world.bayPoint();
  if (s.cargo >= 0) {
    const d = Math.hypot(bay.x - s.x, bay.y - s.y);
    if (d < 80) return { turn: 0, thrust: false, brake: true, cut: false, scan: false, upgrade: null, click: false, mouseX: 0, mouseY: 0 };
    const wp = routeTo(state, bay.x, bay.y);
    return steerTo(state, wp.x, wp.y, true);
  }
  const target = state.target >= 0 ? state.wrecks[state.target] : null;
  if (!target || target.recovered) {
    if (state.scanCooldown <= 0) return { turn: 0, thrust: false, brake: false, cut: false, scan: true, upgrade: null, click: false, mouseX: 0, mouseY: 0 };
    const wp = routeTo(state, bay.x, bay.y);
    return steerTo(state, wp.x, wp.y, true);
  }
  const d = Math.hypot(target.x - s.x, target.y - s.y);
  if (d < 60) {
    return { turn: 0, thrust: false, brake: true, cut: true, scan: false, upgrade: null, click: false, mouseX: 0, mouseY: 0 };
  }
  const wp = routeTo(state, target.x, target.y);
  return steerTo(state, wp.x, wp.y, true);
}

/** Step the autopilot until `stopWhen` is true, the run ends, or the time is up. */
function simulate(world, maxSeconds, stopWhen) {
  let seconds = 0;
  while (seconds < maxSeconds) {
    const events = world.step(SAMPLE, pilot(world), false);
    seconds += SAMPLE;
    if (events & EVENT_OVER) return 'over';
    if (world.state.won) return 'won';
    if (stopWhen && stopWhen(world.state)) return 'staged';
  }
  return 'timeout';
}

/**
 * Set `world` to the named scene (cover, salvage or progress; any other name is the
 * cover) and return the screen to draw over it and the best haul to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'salvage') {
    // First wreck mid-cut: beam, sparks, progress ring, nothing hauled yet.
    simulate(world, 60, (s) => s.ship.cutProgress >= 0.55);
    return { screen: SCREEN_PLAY, best: world.state.credits };
  }
  if (name === 'progress') {
    // Four finds hauled home: a full log, a 4/6 manifest, credits banked, bay in view.
    const done = simulate(world, 260, (s) => s.manifest >= 4);
    return { screen: done === 'won' ? SCREEN_WIN : SCREEN_PLAY, best: world.state.credits };
  }
  // Cover: one find hauled home, the reactor wreck (below the planet, beside the
  // ring) mid-cut. The camera rides the tug, so the planet sits top-left and the
  // ring's arc sweeps the bottom-right of the frame.
  simulate(world, 150, (s) => s.manifest >= 1 && s.ship.cutProgress >= 0.55);
  return { screen: SCREEN_PLAY, best: world.state.credits };
}
