// Flight model and sortie rules for the Kestrel K-2, Skyhook's little
// high-wing tourer: throttle, pitch, roll and yaw with lift, stall, drag
// from gear and flaps, fuel burn and airframe damage.

import { terrainHeight, onRunway, WORLD } from './world.js';

export const MISSIONS = [
  { id: 'rings', name: 'Ring Run', brief: 'Thread all 8 sky rings, then land back at Ternfield.' },
  { id: 'tour', name: 'Island Tour', brief: 'Visit 6 landmarks of the archipelago and come home.' },
  { id: 'landing', name: 'Precision Landing', brief: 'One circuit, one greased touchdown on runway 36.' },
];

export function newSortie(missionId) {
  return {
    mission: missionId, phase: 'flying', time: 0, score: 0,
    x: 0, y: 210, z: -1650, heading: 0, pitch: 0.02, roll: 0,
    speed: 52, throttle: 0.62, fuel: 100, damage: 0,
    gear: false, flaps: 0, brake: false, stalled: false,
    objective: 0, message: '', messageT: 0, result: null,
    vsi: 0, gForce: 1, wind: 3.2, cargo: 3,
  };
}

// Advance the aircraft one step. input: {pitch, roll, yaw, throttleDelta}
export function stepFlight(s, input, dt) {
  if (s.phase !== 'flying') return;
  s.time += dt;
  s.throttle = clamp(s.throttle + input.throttleDelta * dt, 0, 1);
  const authority = clamp(s.speed / 46, 0.25, 1.25); // controls bite with airflow
  s.roll += (input.roll * 1.15 * authority - s.roll * 2.1) * dt;
  s.roll = clamp(s.roll, -1.25, 1.25);
  s.pitch += (input.pitch * 0.62 * authority - s.pitch * 1.15) * dt;
  s.pitch = clamp(s.pitch, -0.62, 0.55);
  const turnRate = Math.tan(s.roll) * 9.81 / Math.max(24, s.speed) + input.yaw * 0.16 * authority;
  s.heading += turnRate * dt;
  s.gForce = 1 / Math.max(0.35, Math.cos(s.roll)) + input.pitch * 0.7;

  // Energy: engine thrust against drag, gravity along the flight path.
  const drag = 0.0016 * s.speed * s.speed + (s.gear ? 1.5 : 0) + s.flaps * 1.1 + (s.brake ? 3.4 : 0);
  const thrust = s.fuel > 0 ? s.throttle * 9.0 : 0;
  s.speed += (thrust - drag - Math.sin(s.pitch) * 9.81) * dt;
  s.speed = clamp(s.speed, 0, 118);
  s.stalled = s.speed < 27 && s.y > terrainHeight(s.x, s.z) + 12;
  if (s.stalled) { s.pitch -= 0.5 * dt; s.roll += Math.sin(s.time * 7) * 0.35 * dt; }

  const liftSink = s.stalled ? -9 : clamp((s.speed - 34) * 0.055, -3.2, 2.4);
  const climb = Math.sin(s.pitch) * s.speed + liftSink;
  s.vsi = climb;
  const groundSpeed = Math.cos(s.pitch) * s.speed;
  s.x += Math.sin(s.heading) * groundSpeed * dt + s.wind * 0.35 * dt;
  s.z += Math.cos(s.heading) * groundSpeed * dt;
  s.y += climb * dt;
  s.fuel = Math.max(0, s.fuel - dt * (0.03 + s.throttle * 0.11));
  if (s.messageT > 0) s.messageT -= dt;

  const ground = Math.max(terrainHeight(s.x, s.z), WORLD.seaLevel);
  if (s.y <= ground + 2.2) touchDown(s, ground);
}

function touchDown(s, ground) {
  const sink = -s.vsi;
  const aligned = Math.abs(angleWrap(s.heading)) < 0.22 || Math.abs(angleWrap(s.heading - Math.PI)) < 0.22;
  if (onRunway(s.x, s.z) && s.gear && aligned && s.speed < 58 && sink < 5.2) {
    const smoothness = Math.max(0, 100 - sink * 16 - Math.abs(s.x) * 1.4);
    s.phase = 'landed';
    s.result = { title: sink < 1.4 ? 'Greased it on!' : 'Down safely', detail: `Touchdown smoothness ${Math.round(smoothness)}% at ${Math.round(s.speed * 1.944)} kt.` };
    s.score += Math.round(300 + smoothness * 4 + s.fuel * 2 - s.damage * 3);
  } else if (ground <= 0.5 && s.speed < 46 && sink < 4) {
    s.phase = 'landed';
    s.result = { title: 'Ditched in the bay', detail: 'The Kestrel floats, the ferry is coming. No style points.' };
    s.score += 60;
  } else {
    s.phase = 'crashed';
    const why = !s.gear ? 'Gear was still up.' : sink >= 5.2 ? `Sink rate ${sink.toFixed(1)} m/s was far too much.` : 'That was not a runway.';
    s.result = { title: 'Airframe bent', detail: why + ' Press R to fly the sortie again.' };
    s.damage = 100;
  }
  s.y = ground + 2.2; s.speed = 0;
}

// Check the active objective list; returns true when one is completed.
export function checkObjective(s, targets) {
  const t = targets[s.objective];
  if (!t || s.phase !== 'flying') return false;
  const d = Math.hypot(s.x - t.x, s.y - t.y, s.z - t.z);
  if (d < (t.r || 50)) {
    s.objective++;
    s.score += 250;
    s.message = `${t.name} — clear! +250`;
    s.messageT = 3;
    if (s.objective >= targets.length) {
      s.message = 'Course complete — land at Ternfield to bank the score.';
      s.messageT = 5;
    }
    return true;
  }
  return false;
}

export function gradeFor(score, missionId) {
  const par = missionId === 'landing' ? 700 : 2600;
  const ratio = score / par;
  return ratio > 1.05 ? 'S — Skyhook ace' : ratio > 0.85 ? 'A — Island regular'
    : ratio > 0.6 ? 'B — Fair-weather flyer' : ratio > 0.35 ? 'C — Still learning the coast' : 'D — The ferry knows your name';
}

export function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
export function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDeg(s) {
  return ((s.heading * 180 / Math.PI) % 360 + 360) % 360;
}
