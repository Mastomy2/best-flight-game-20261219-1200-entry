// Skyhook Archipelago — a complete little flight game: three missions over
// a volcanic island chain in the Kestrel K-2, chase and cockpit cameras,
// rings to thread, landmarks to visit and a runway to grease.

import { RINGS, LANDMARKS, WORLD } from './world.js';
import { MISSIONS, newSortie, stepFlight, checkObjective, gradeFor, clamp } from './flight.js';
import {
  makeCamera, drawSky, drawSea, drawTerrain, drawAirfield, drawScatter,
  drawRings, drawLandmarkMarkers, drawAircraft, drawShadow, drawBirds,
} from './render3d.js';
import { drawHud, drawCockpit, formatTime } from './hud.js';
import { makeInput, CONTROL_LINES } from './input.js';
import { makeAudio } from './audio.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const input = makeInput(canvas);
const audio = makeAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let view = 'chase';
let screen = 'menu';           // menu | flying | paused | done
let mission = MISSIONS[0];
let sortie = newSortie(mission.id);
let particles = [];
let cargoDrops = [];
let clock = 0;
let lastStamp = performance.now();

function targetsFor(m) {
  if (m.id === 'rings') return RINGS;
  if (m.id === 'tour') return LANDMARKS;
  return [{ x: 0, y: 130, z: -1250, r: 130, name: 'Finals gate' }];
}

function startMission(m) {
  mission = m;
  sortie = newSortie(m.id);
  if (m.id === 'landing') {
    Object.assign(sortie, { x: 0, y: 190, z: -2600, speed: 47, throttle: 0.42, gear: true, flaps: 1 });
  }
  if (m.id === 'tour') Object.assign(sortie, { y: 320, speed: 58, throttle: 0.7 });
  sortie.message = m.brief;
  sortie.messageT = 4.5;
  particles = []; cargoDrops = [];
  screen = 'flying';
  audio.start();
}

// Screenshot staging: ?shot=cover|cockpit|rings|landing poses the aircraft
// in real flight so the maker can photograph the game's own renderer.
function stageShot(name) {
  startMission(MISSIONS[0]);
  if (name === 'cover') {
    Object.assign(sortie, { x: 60, y: 275, z: 1020, heading: 0.27, pitch: 0.04, roll: -0.36, speed: 61, throttle: 0.78, objective: 1, score: 250, time: 96 });
    sortie.message = 'Gullwing Turn — clear! +250'; sortie.messageT = 3;
  } else if (name === 'cockpit') {
    Object.assign(sortie, { x: -20, y: 175, z: -1080, heading: 0.02, pitch: -0.03, roll: 0.08, speed: 49, throttle: 0.55, gear: true, flaps: 1, objective: 8, score: 2000, time: 402 });
    view = 'cockpit';
    sortie.message = 'Finals Gate — clear! +250'; sortie.messageT = 3;
  } else if (name === 'rings') {
    Object.assign(sortie, { x: 1880, y: 615, z: 2320, heading: 0.8, pitch: 0.06, roll: 0.42, speed: 66, throttle: 0.85, objective: 3, score: 750, time: 188 });
    sortie.message = 'Volcano Shoulder — clear! +250'; sortie.messageT = 3;
  } else if (name === 'landing') {
    startMission(MISSIONS[2]);
    Object.assign(sortie, { x: 215, y: 150, z: -980, heading: -0.12, pitch: -0.05, roll: -0.08, speed: 41, throttle: 0.3, gear: true, flaps: 2, objective: 1, score: 250, time: 74 });
    sortie.message = 'Runway 36 in sight — PAPI two white, two red'; sortie.messageT = 4;
  }
  clock = 12.4;
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(document.documentElement.clientWidth * dpr);
  canvas.height = Math.round(document.documentElement.clientHeight * dpr);
}
addEventListener('resize', resize);
resize();

function handleEvents() {
  for (const code of input.drainEvents()) {
    if (screen === 'menu') {
      const idx = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
      if (idx >= 0) startMission(MISSIONS[idx]);
      if (code === 'PointerDown') {
        const { clickX, clickY } = input.mouse;
        MISSIONS.forEach((m, i) => {
          if (clickX > 0.3 && clickX < 0.7 && clickY > 0.47 + i * 0.115 && clickY < 0.565 + i * 0.115) startMission(m);
        });
      }
      continue;
    }
    if (code === 'KeyC') view = view === 'chase' ? 'cockpit' : 'chase';
    if (code === 'KeyM') input.mouse.steer = !input.mouse.steer;
    if (code === 'KeyP' && (screen === 'flying' || screen === 'paused')) screen = screen === 'flying' ? 'paused' : 'flying';
    if (code === 'KeyR') startMission(mission);
    if (code === 'Escape') screen = 'menu';
    if (screen !== 'flying') continue;
    if (code === 'KeyG') { sortie.gear = !sortie.gear; sortie.message = sortie.gear ? 'Gear down — three greens' : 'Gear up'; sortie.messageT = 2; }
    if (code === 'KeyF') { sortie.flaps = (sortie.flaps + 1) % 3; sortie.message = `Flaps ${['up', 'take-off', 'landing'][sortie.flaps]}`; sortie.messageT = 2; }
    if (code === 'KeyB') sortie.brake = !sortie.brake;
    if (code === 'WheelUp') sortie.throttle = clamp(sortie.throttle + 0.07, 0, 1);
    if (code === 'WheelDown') sortie.throttle = clamp(sortie.throttle - 0.07, 0, 1);
    if (code === 'Space') dropCargo();
  }
}

function dropCargo() {
  if (sortie.cargo <= 0) { sortie.message = 'Cargo bay empty'; sortie.messageT = 2; return; }
  sortie.cargo--;
  cargoDrops.push({ x: sortie.x, y: sortie.y - 4, z: sortie.z, vy: 0, landed: false });
  sortie.message = 'Cargo away — watch the chute'; sortie.messageT = 2.5;
}

function update(dt) {
  clock += dt;
  handleEvents();
  if (screen !== 'flying' || shot) { audio.update(sortie, false); return; }
  const before = sortie.phase;
  stepFlight(sortie, input.axes(), dt);
  if (checkObjective(sortie, targetsFor(mission))) audio.chime();
  if (before === 'flying' && sortie.phase !== 'flying') {
    audio.thump(sortie.phase === 'crashed');
    screen = 'done';
  }
  // Wingtip vapour when pulling hard in moist island air.
  if (sortie.gForce > 1.55 && sortie.speed > 44) {
    const w = canvas.width, h = canvas.height;
    for (const side of [-1, 1]) {
      particles.push({
        x: w / 2 + side * w * 0.185, y: h * 0.56, r: 3 + Math.random() * 5, a: 0.5,
      });
    }
  }
  particles = particles
    .map((p) => ({ ...p, y: p.y + 46 * dt, r: p.r + 26 * dt, a: p.a - dt * 0.55 }))
    .filter((p) => p.a > 0)
    .slice(-140);
  for (const c of cargoDrops) {
    if (c.landed) continue;
    c.vy = Math.min(c.vy + 9.81 * dt, 7);
    c.y -= c.vy * dt;
    if (c.y <= 4) { c.landed = true; sortie.score += 120; sortie.message = 'Cargo delivered +120'; sortie.messageT = 3; audio.chime(); }
  }
  audio.update(sortie, true);
}

function drawScene(w, h) {
  const cam = makeCamera(sortie, view, clock);
  drawSky(ctx, w, h, cam, sortie);
  drawSea(ctx, w, h, cam, sortie, clock);
  drawTerrain(ctx, w, h, cam, sortie);
  drawAirfield(ctx, w, h, cam, sortie, clock);
  drawScatter(ctx, w, h, cam, sortie, clock);
  if (mission.id === 'rings') drawRings(ctx, w, h, cam, sortie, clock, sortie.objective, RINGS);
  if (mission.id === 'tour') drawLandmarkMarkers(ctx, w, h, cam, sortie, clock, sortie.objective);
  if (mission.id === 'landing' && sortie.objective === 0) drawRings(ctx, w, h, cam, sortie, clock, 0, targetsFor(mission));
  drawBirds(ctx, w, h, cam, sortie, clock);
  if (view === 'chase') {
    drawShadow(ctx, w, h, cam, sortie);
    drawAircraft(ctx, w, h, sortie, clock, particles);
  } else {
    drawCockpit(ctx, w, h, sortie, clock);
  }
}

function drawMenu(w, h) {
  // Live backdrop: the Kestrel circling Ternfield behind the title.
  sortie.heading = Math.sin(clock * 0.07) * 0.5 + 0.35;
  sortie.roll = Math.sin(clock * 0.07) * 0.4;
  Object.assign(sortie, { x: 300, y: 330, z: 200, speed: 60, throttle: 0.75, objective: 1, score: 250 });
  drawScene(w, h);
  ctx.fillStyle = 'rgba(8,26,42,0.34)'; ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.round(h * 0.085)}px system-ui, sans-serif`;
  ctx.shadowColor = 'rgba(0,40,70,0.6)'; ctx.shadowBlur = 18;
  ctx.fillText('SKYHOOK', w / 2, h * 0.17);
  ctx.font = `800 ${Math.round(h * 0.04)}px system-ui, sans-serif`;
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('A R C H I P E L A G O', w / 2, h * 0.225);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#eaf6ff'; ctx.font = `600 ${Math.round(h * 0.024)}px system-ui, sans-serif`;
  ctx.fillText('Fly the Kestrel K-2 over a volcanic island chain — rings, landmarks, one greasy runway.', w / 2, h * 0.275);
  MISSIONS.forEach((m, i) => {
    const bw = w * 0.4, bh = h * 0.095, bx = w / 2 - bw / 2, by = h * (0.47 + i * 0.115);
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 16);
    ctx.fillStyle = 'rgba(10,34,54,0.78)'; ctx.fill();
    ctx.strokeStyle = i === 0 ? '#ffd23e' : 'rgba(140,210,255,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#ffd23e'; ctx.font = `800 ${Math.round(h * 0.03)}px system-ui, sans-serif`;
    ctx.fillText(`${i + 1} · ${m.name}`, w / 2, by + bh * 0.42);
    ctx.fillStyle = '#eaf6ff'; ctx.font = `600 ${Math.round(h * 0.021)}px system-ui, sans-serif`;
    ctx.fillText(m.brief, w / 2, by + bh * 0.74);
  });
  // Controls card, bottom-left.
  const cw = 360, chh = 44 + CONTROL_LINES.length * 25;
  ctx.beginPath(); ctx.roundRect(24, h - chh - 24, cw, chh, 14);
  ctx.fillStyle = 'rgba(10,26,40,0.66)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,255,0.35)'; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd23e';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('CONTROLS', 44, h - chh + 12);
  ctx.font = '600 15px system-ui, sans-serif';
  CONTROL_LINES.forEach(([key, what], i) => {
    ctx.fillStyle = '#7ce7ff'; ctx.fillText(key, 44, h - chh + 42 + i * 25);
    ctx.fillStyle = '#eaf6ff'; ctx.fillText(what, 196, h - chh + 42 + i * 25);
  });
  ctx.textAlign = 'center'; ctx.fillStyle = '#cfe9f7';
  ctx.font = `600 ${Math.round(h * 0.02)}px system-ui, sans-serif`;
  ctx.fillText('Click a mission or press 1 · 2 · 3 — sound starts with the engine', w / 2, h * 0.955);
}

function drawDone(w, h) {
  drawScene(w, h);
  drawHud(ctx, w, h, sortie, mission, targetsFor(mission));
  ctx.fillStyle = 'rgba(8,26,42,0.45)'; ctx.fillRect(0, 0, w, h);
  const bw = Math.min(680, w * 0.62), bh = h * 0.46, bx = w / 2 - bw / 2, by = h * 0.27;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 22);
  ctx.fillStyle = 'rgba(10,34,54,0.92)'; ctx.fill();
  ctx.strokeStyle = sortie.phase === 'landed' ? '#8be26b' : '#ff5a4e'; ctx.lineWidth = 3; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(h * 0.052)}px system-ui, sans-serif`;
  ctx.fillText(sortie.result.title, w / 2, by + bh * 0.24);
  ctx.fillStyle = '#eaf6ff'; ctx.font = `600 ${Math.round(h * 0.025)}px system-ui, sans-serif`;
  ctx.fillText(sortie.result.detail, w / 2, by + bh * 0.4);
  ctx.fillStyle = '#ffd23e'; ctx.font = `800 ${Math.round(h * 0.038)}px system-ui, sans-serif`;
  ctx.fillText(`Score ${sortie.score} · ${formatTime(sortie.time)} · Fuel ${Math.round(sortie.fuel)}%`, w / 2, by + bh * 0.6);
  ctx.fillStyle = '#7ce7ff'; ctx.font = `800 ${Math.round(h * 0.03)}px system-ui, sans-serif`;
  ctx.fillText(gradeFor(sortie.score, mission.id), w / 2, by + bh * 0.74);
  ctx.fillStyle = '#cfe9f7'; ctx.font = `600 ${Math.round(h * 0.022)}px system-ui, sans-serif`;
  ctx.fillText('R fly it again · Esc back to the hangar', w / 2, by + bh * 0.9);
}

function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000 || 0.016);
  lastStamp = stamp;
  if (!shot) update(dt);
  else clock += 0; // staged screenshots hold a frozen, photogenic instant
  const w = canvas.width, h = canvas.height;
  if (screen === 'menu') drawMenu(w, h);
  else if (screen === 'done') drawDone(w, h);
  else {
    drawScene(w, h);
    drawHud(ctx, w, h, sortie, mission, targetsFor(mission), view);
    if (screen === 'paused') {
      ctx.fillStyle = 'rgba(8,26,42,0.5)'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
      ctx.font = `900 ${Math.round(h * 0.06)}px system-ui, sans-serif`;
      ctx.fillText('PAUSED', w / 2, h / 2);
      ctx.font = `600 ${Math.round(h * 0.026)}px system-ui, sans-serif`;
      ctx.fillText('P resume · R restart · Esc hangar', w / 2, h / 2 + h * 0.07);
    }
  }
  requestAnimationFrame(frame);
}

if (shot) stageShot(shot);
requestAnimationFrame(frame);
