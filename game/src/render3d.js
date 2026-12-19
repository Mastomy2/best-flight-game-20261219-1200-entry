// Software 3D renderer: painter-sorted terrain mesh, sea, sky, clouds,
// airfield, rings and the Kestrel herself, all on one 2D canvas.

import { terrainHeight, terrainColour, hash2, WORLD, RINGS, LANDMARKS, scatterNear, TURBINES, BOATS } from './world.js';
import { clamp } from './flight.js';

export function makeCamera(s, view, t) {
  const back = view === 'cockpit' ? 0 : 40;
  const up = view === 'cockpit' ? 2.4 : 13.5;
  const camPitch = s.pitch * (view === 'cockpit' ? 1 : 0.55);
  const fwd = dirFrom(s.heading, camPitch);
  const pos = {
    x: s.x - fwd.x * back, y: s.y - fwd.y * back + up, z: s.z - fwd.z * back,
  };
  const roll = s.roll * (view === 'cockpit' ? 1 : 0.38);
  const right0 = { x: Math.cos(s.heading), y: 0, z: -Math.sin(s.heading) };
  const up0 = cross(fwd, right0);
  const right = add(scale(right0, Math.cos(roll)), scale(up0, Math.sin(roll)));
  const upv = add(scale(up0, Math.cos(roll)), scale(right0, -Math.sin(roll)));
  return { pos, fwd, right, up: upv, t };
}

function dirFrom(heading, pitch) {
  return {
    x: Math.sin(heading) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: Math.cos(heading) * Math.cos(pitch),
  };
}
function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }
function scale(a, k) { return { x: a.x * k, y: a.y * k, z: a.z * k }; }
function add(a, b) { return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }; }

// Project a world point; null when behind the camera.
export function project(cam, p, w, h) {
  const dx = p.x - cam.pos.x, dy = p.y - cam.pos.y, dz = p.z - cam.pos.z;
  const cz = dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z;
  if (cz < 2) return null;
  const cx = dx * cam.right.x + dy * cam.right.y + dz * cam.right.z;
  const cy = dx * cam.up.x + dy * cam.up.y + dz * cam.up.z;
  const f = h * 0.92;
  return { x: w / 2 + cx / cz * f, y: h / 2 - cy / cz * f, z: cz, s: f / cz };
}

// Clip a world polygon against the camera near plane, then project it.
// Without this, terrain cells under the aircraft vanish whole and leave
// a pale hole in the foreground.
export function clipProject(cam, points, w, h) {
  const near = 3;
  let poly3 = points.map((p) => {
    const dx = p.x - cam.pos.x, dy = p.y - cam.pos.y, dz = p.z - cam.pos.z;
    return {
      x: dx * cam.right.x + dy * cam.right.y + dz * cam.right.z,
      y: dx * cam.up.x + dy * cam.up.y + dz * cam.up.z,
      z: dx * cam.fwd.x + dy * cam.fwd.y + dz * cam.fwd.z,
    };
  });
  const clipped = [];
  for (let i = 0; i < poly3.length; i++) {
    const a = poly3[i], b = poly3[(i + 1) % poly3.length];
    if (a.z >= near) clipped.push(a);
    if ((a.z >= near) !== (b.z >= near)) {
      const t = (near - a.z) / (b.z - a.z);
      clipped.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: near });
    }
  }
  if (clipped.length < 3) return null;
  const f = h * 0.92;
  return clipped.map((p) => ({ x: w / 2 + p.x / p.z * f, y: h / 2 - p.y / p.z * f, z: p.z, s: f / p.z }));
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, w, h, cam, s) {
  const horizon = h / 2 + Math.tan(s.pitch * 0.55) * h * 0.92;
  const g = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  g.addColorStop(0, '#2e6fc2'); g.addColorStop(0.55, '#6db3e8'); g.addColorStop(1, '#cfe9f7');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // Sun with a warm halo, fixed over the western sea.
  const sun = project(cam, { x: s.x - 9000, y: 2600, z: s.z + 5200 }, w, h);
  if (sun) {
    const rg = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    rg.addColorStop(0, 'rgba(255,244,190,0.95)'); rg.addColorStop(0.25, 'rgba(255,226,140,0.45)'); rg.addColorStop(1, 'rgba(255,226,140,0)');
    ctx.fillStyle = rg; ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, 7); ctx.fill();
  }
  drawClouds(ctx, w, h, cam, s);
}

function drawClouds(ctx, w, h, cam, s) {
  ctx.save();
  for (let i = 0; i < 46; i++) {
    const a = hash2(i, 7) * Math.PI * 2;
    const dist = 2600 + hash2(i, 13) * 5200;
    const cx = s.x + Math.sin(a) * dist, cz = s.z + Math.cos(a) * dist;
    const cy = 640 + hash2(i, 29) * 520;
    const p = project(cam, { x: cx, y: cy, z: cz }, w, h);
    if (!p || p.x < -320 || p.x > w + 320) continue;
    const size = clamp(9000 / p.z, 26, 190);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (let k = 0; k < 5; k++) {
      const ox = (hash2(i, k) - 0.5) * size * 2.1;
      const oy = (hash2(k, i) - 0.5) * size * 0.42;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, size * (0.55 + hash2(i + k, 3) * 0.5), size * 0.3, 0, 0, 7);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,214,238,0.5)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + size * 0.24, size * 1.15, size * 0.2, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
}

export function drawSea(ctx, w, h, cam, s, t) {
  const R = 9000, y = 0;
  const corners = clipProject(cam, [
    { x: s.x - R, y, z: s.z - R }, { x: s.x + R, y, z: s.z - R },
    { x: s.x + R, y, z: s.z + R }, { x: s.x - R, y, z: s.z + R },
  ], w, h);
  if (!corners) return;
  const g = ctx.createLinearGradient(0, h * 0.42, 0, h);
  g.addColorStop(0, '#3d8fc4'); g.addColorStop(0.5, '#24719f'); g.addColorStop(1, '#155a86');
  poly(ctx, corners, g);
  // Sun glitter: short deterministic dashes on the water.
  ctx.strokeStyle = 'rgba(255,240,190,0.35)'; ctx.lineWidth = 1.6;
  for (let i = 0; i < 90; i++) {
    const gx = s.x + (hash2(i, Math.floor(t * 0.7)) - 0.5) * 4200;
    const gz = s.z + (hash2(Math.floor(t * 0.7), i) - 0.5) * 4200;
    const p = project(cam, { x: gx, y: 0.4, z: gz }, w, h);
    if (!p || p.z > 3200) continue;
    const len = clamp(2600 / p.z, 3, 26);
    ctx.beginPath(); ctx.moveTo(p.x - len, p.y); ctx.lineTo(p.x + len, p.y); ctx.stroke();
  }
}

// Terrain mesh around the aircraft, far cells first.
export function drawTerrain(ctx, w, h, cam, s) {
  const step = 150, span = 24; // 48x48 cells over ~7.2 km
  const ox = Math.round(s.x / step) * step, oz = Math.round(s.z / step) * step;
  const cells = [];
  for (let ix = -span; ix < span; ix++) for (let iz = -span; iz < span; iz++) {
    const x = ox + ix * step, z = oz + iz * step;
    const h00 = terrainHeight(x, z), h10 = terrainHeight(x + step, z);
    const h01 = terrainHeight(x, z + step), h11 = terrainHeight(x + step, z + step);
    const hMax = Math.max(h00, h10, h01, h11);
    if (hMax < 0.8) continue; // open water is the sea quad's job
    const cxp = x + step / 2, czp = z + step / 2;
    const dist = Math.hypot(cxp - cam.pos.x, czp - cam.pos.z);
    cells.push({ x, z, h00, h10, h01, h11, dist });
  }
  cells.sort((a, b) => b.dist - a.dist);
  for (const c of cells) {
    const pts = clipProject(cam, [
      { x: c.x, y: c.h00, z: c.z }, { x: c.x + step, y: c.h10, z: c.z },
      { x: c.x + step, y: c.h11, z: c.z + step }, { x: c.x, y: c.h01, z: c.z + step },
    ], w, h);
    if (!pts) continue;
    const hMid = (c.h00 + c.h11) / 2;
    const slope = Math.max(Math.abs(c.h10 - c.h00), Math.abs(c.h01 - c.h00)) / step;
    let colour = terrainColour(c.x, c.z, hMid, slope);
    if (c.dist > 4200) colour = shade(colour, 0.72); // aerial haze
    else if (c.dist > 2600) colour = shade(colour, 0.86);
    poly(ctx, pts, colour);
    ctx.strokeStyle = 'rgba(20,50,30,0.10)'; ctx.lineWidth = 1; ctx.stroke();
  }
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k + 160 * (1 - k));
  const g = Math.round(((n >> 8) & 255) * k + 195 * (1 - k));
  const b = Math.round((n & 255) * k + 225 * (1 - k));
  return `rgb(${r},${g},${b})`;
}

export function drawAirfield(ctx, w, h, cam, s, t) {
  const r = WORLD.runway, y = r.elevation + 0.6;
  const P = (x, z, yy = y) => project(cam, { x, y: yy, z }, w, h);
  const strip = [P(-r.width / 2, -r.length / 2), P(r.width / 2, -r.length / 2), P(r.width / 2, r.length / 2), P(-r.width / 2, r.length / 2)];
  if (strip.some((p) => !p)) return;
  poly(ctx, strip, '#3c4148');
  // Threshold piano keys, centreline dashes, edge lines.
  ctx.fillStyle = '#f4f6f8';
  for (const end of [-1, 1]) for (let i = -3; i <= 3; i++) {
    const a = P(i * 5.4 - 1.6, end * (r.length / 2 - 46)), b = P(i * 5.4 + 1.6, end * (r.length / 2 - 46));
    const c = P(i * 5.4 + 1.6, end * (r.length / 2 - 8)), d = P(i * 5.4 - 1.6, end * (r.length / 2 - 8));
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#f4f6f8');
  }
  for (let z = -r.length / 2 + 80; z < r.length / 2 - 60; z += 64) {
    const a = P(-1.1, z), b = P(1.1, z), c = P(1.1, z + 30), d = P(-1.1, z + 30);
    if (a && b && c && d) poly(ctx, [a, b, c, d], '#ffffff');
  }
  // Edge + approach lights, PAPI beside the touchdown zone.
  for (let z = -r.length / 2; z <= r.length / 2; z += 76) for (const side of [-1, 1]) {
    const p = P(side * (r.width / 2 + 3), z, y + 1.2);
    if (p) glowDot(ctx, p, '#ffd98a', clamp(240 / p.z, 1.2, 5));
  }
  for (let i = 1; i <= 7; i++) {
    const p = P(0, -r.length / 2 - i * 52, y + 1);
    if (p) glowDot(ctx, p, i % 2 ? '#ffffff' : '#ffe9a8', clamp(300 / p.z, 1.4, 6));
  }
  for (let i = 0; i < 4; i++) {
    const p = P(-r.width / 2 - 9 - i * 5, -r.length / 2 + 150, y + 1.4);
    if (p) glowDot(ctx, p, i < 2 ? '#ffffff' : '#ff4b3e', clamp(320 / p.z, 1.6, 6));
  }
  drawBuilding(ctx, w, h, cam, 150, -180, 90, 26, 46, '#b8563f', '#7e3a2a'); // hangar
  drawBuilding(ctx, w, h, cam, 215, 40, 60, 20, 38, '#d8cfc0', '#8a5a3c');  // clubhouse
  drawTower(ctx, w, h, cam, 170, 210, t);
  drawWindsock(ctx, w, h, cam, -95, -320, t);
}

function glowDot(ctx, p, colour, radius) {
  ctx.save();
  ctx.shadowColor = colour; ctx.shadowBlur = radius * 3;
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, 7); ctx.fill();
  ctx.restore();
}

function drawBuilding(ctx, w, h, cam, x, z, width, height, depth, wall, roof) {
  const base = terrainHeight(x, z);
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => ({
    lo: project(cam, { x: x + sx * width / 2, y: base, z: z + sz * depth / 2 }, w, h),
    hi: project(cam, { x: x + sx * width / 2, y: base + height, z: z + sz * depth / 2 }, w, h),
  }));
  if (c.some((p) => !p.lo || !p.hi)) return;
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    poly(ctx, [a.lo, b.lo, b.hi, a.hi], i % 2 ? shade(wall, 0.82) : wall);
  }
  poly(ctx, c.map((p) => p.hi), roof);
}

function drawTower(ctx, w, h, cam, x, z, t) {
  const base = terrainHeight(x, z);
  drawBuilding(ctx, w, h, cam, x, z, 17, 52, 17, '#e8e2d4', '#39506b');
  const cab = project(cam, { x, y: base + 58, z }, w, h);
  if (!cab) return;
  const s = clamp(2600 / cab.z, 3, 34);
  ctx.fillStyle = '#22384f'; ctx.fillRect(cab.x - s, cab.y - s * 0.5, s * 2, s * 0.72);
  ctx.fillStyle = '#9fd8f2'; ctx.fillRect(cab.x - s * 0.88, cab.y - s * 0.4, s * 1.76, s * 0.42);
  if (Math.sin(t * 2.4) > 0.55) glowDot(ctx, { x: cab.x, y: cab.y - s * 0.72 }, '#7dff9a', clamp(300 / cab.z, 1.6, 5));
}

function drawWindsock(ctx, w, h, cam, x, z, t) {
  const base = terrainHeight(x, z);
  const top = project(cam, { x, y: base + 15, z }, w, h);
  const foot = project(cam, { x, y: base, z }, w, h);
  if (!top || !foot) return;
  ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = clamp(90 / top.z, 1, 3);
  ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
  const len = clamp(1500 / top.z, 4, 42);
  const droop = Math.sin(t * 2.1) * len * 0.12;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#ff7a2f';
    const x0 = top.x + len * i / 4, x1 = top.x + len * (i + 1) / 4;
    const r0 = len * 0.16 * (1 - i * 0.16), r1 = len * 0.16 * (1 - (i + 1) * 0.16);
    poly(ctx, [
      { x: x0, y: top.y - r0 + droop * i / 4 }, { x: x1, y: top.y - r1 + droop * (i + 1) / 4 },
      { x: x1, y: top.y + r1 + droop * (i + 1) / 4 }, { x: x0, y: top.y + r0 + droop * i / 4 },
    ], ctx.fillStyle);
  }
}

export function drawScatter(ctx, w, h, cam, s, t) {
  const items = scatterNear(s.x, s.z, 1500)
    .map((it) => ({ ...it, p: project(cam, { x: it.x, y: it.h, z: it.z }, w, h) }))
    .filter((it) => it.p && it.p.z < 2400)
    .sort((a, b) => b.p.z - a.p.z);
  for (const it of items) {
    const size = clamp(2600 / it.p.z, 2, 46) * it.s;
    if (it.kind === 'house') {
      ctx.fillStyle = ['#f0e6d2', '#e8d8c8', '#dfe8ee'][Math.floor(it.seed * 91) % 3];
      ctx.fillRect(it.p.x - size * 0.7, it.p.y - size * 0.75, size * 1.4, size * 0.75);
      poly(ctx, [
        { x: it.p.x - size * 0.85, y: it.p.y - size * 0.75 },
        { x: it.p.x, y: it.p.y - size * 1.3 },
        { x: it.p.x + size * 0.85, y: it.p.y - size * 0.75 },
      ], '#a6503a');
    } else {
      ctx.fillStyle = '#5d4630';
      ctx.fillRect(it.p.x - size * 0.07, it.p.y - size * 0.5, size * 0.14, size * 0.5);
      ctx.fillStyle = it.seed > 0.3 ? '#2e6b34' : '#3c7f3a';
      poly(ctx, [
        { x: it.p.x, y: it.p.y - size * 1.9 },
        { x: it.p.x - size * 0.55, y: it.p.y - size * 0.35 },
        { x: it.p.x + size * 0.55, y: it.p.y - size * 0.35 },
      ], ctx.fillStyle);
    }
  }
  for (const tb of TURBINES) {
    const top = project(cam, { x: tb.x, y: tb.h + 74, z: tb.z }, w, h);
    const foot = project(cam, { x: tb.x, y: tb.h, z: tb.z }, w, h);
    if (!top || !foot || top.z > 5200) continue;
    ctx.strokeStyle = '#eef2f4'; ctx.lineWidth = clamp(240 / top.z, 1, 4);
    ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    const blade = clamp(3400 / top.z, 4, 58);
    ctx.lineWidth = clamp(120 / top.z, 1, 3);
    for (let i = 0; i < 3; i++) {
      const a = t * 1.7 + i * Math.PI * 2 / 3;
      ctx.beginPath(); ctx.moveTo(top.x, top.y);
      ctx.lineTo(top.x + Math.cos(a) * blade, top.y + Math.sin(a) * blade); ctx.stroke();
    }
  }
  for (const boat of BOATS) {
    const p = project(cam, { x: boat.x + Math.sin(t * 0.05 + boat.heading) * 60, y: 2, z: boat.z }, w, h);
    if (!p || p.z > 4200) continue;
    const size = clamp(3200 / p.z, 3, 40);
    ctx.fillStyle = '#f2f2ee';
    poly(ctx, [
      { x: p.x - size, y: p.y }, { x: p.x + size, y: p.y },
      { x: p.x + size * 0.6, y: p.y + size * 0.32 }, { x: p.x - size * 0.6, y: p.y + size * 0.32 },
    ], '#e8e4da');
    poly(ctx, [
      { x: p.x, y: p.y - size * 1.7 }, { x: p.x, y: p.y }, { x: p.x + size * 0.8, y: p.y },
    ], '#ffffff');
  }
  // Lighthouse on its islet east of the field.
  const lh = { x: 2950, z: -1150 };
  const lhBase = Math.max(terrainHeight(lh.x, lh.z), 2);
  const lhTop = project(cam, { x: lh.x, y: lhBase + 86, z: lh.z }, w, h);
  const lhFoot = project(cam, { x: lh.x, y: lhBase, z: lh.z }, w, h);
  if (lhTop && lhFoot && lhTop.z < 7000) {
    const wid = clamp(1500 / lhTop.z, 2, 20);
    for (let i = 0; i < 5; i++) {
      const y0 = lhFoot.y + (lhTop.y - lhFoot.y) * i / 5;
      const y1 = lhFoot.y + (lhTop.y - lhFoot.y) * (i + 1) / 5;
      ctx.fillStyle = i % 2 ? '#d64541' : '#f6f2e8';
      ctx.fillRect(lhFoot.x - wid * (1 - i * 0.09), y1, wid * 2 * (1 - i * 0.09), y0 - y1);
    }
    glowDot(ctx, lhTop, '#fff2b0', clamp(360 / lhTop.z, 2, 7));
  }
}

export function drawRings(ctx, w, h, cam, s, t, activeIndex, targets) {
  const list = targets || RINGS;
  list.forEach((ring, i) => {
    if (i < activeIndex) return;
    const active = i === activeIndex;
    const pulse = active ? 1 + Math.sin(t * 3.2) * 0.035 : 1;
    const pts = [];
    for (let k = 0; k <= 36; k++) {
      const a = k / 36 * Math.PI * 2;
      // Rings face the pilot flying the course: the circle's normal lies
      // along the leg from the previous gate (or the runway) to this one.
      const prev = i > 0 ? list[i - 1] : { x: 0, z: -600 };
      const leg = Math.atan2(ring.x - prev.x, ring.z - prev.z);
      const lx = Math.cos(a) * ring.r * pulse, ly = Math.sin(a) * ring.r * pulse;
      const p = project(cam, {
        x: ring.x + lx * Math.cos(leg), y: ring.y + ly, z: ring.z - lx * Math.sin(leg),
      }, w, h);
      if (p) pts.push(p);
    }
    if (pts.length < 8) return;
    ctx.save();
    ctx.strokeStyle = active ? '#ffd23e' : 'rgba(94,225,255,0.75)';
    ctx.lineWidth = active ? 7 : 4;
    ctx.shadowColor = active ? '#ffb52e' : '#37c8e8';
    ctx.shadowBlur = active ? 22 : 10;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.restore();
    if (active) {
      const centre = project(cam, ring, w, h);
      if (centre) {
        // Beacon pillar so the next gate reads from kilometres away.
        const foot = project(cam, { x: ring.x, y: Math.max(terrainHeight(ring.x, ring.z), 0), z: ring.z }, w, h);
        if (foot) {
          ctx.strokeStyle = 'rgba(255,210,62,0.4)'; ctx.lineWidth = 3;
          ctx.setLineDash([10, 12]);
          ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(foot.x, foot.y); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = '#fff3c4';
        ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(10,35,55,0.85)'; ctx.shadowBlur = 6;
        ctx.fillText(ring.name, centre.x, centre.y - ring.r * centre.s - 14);
        ctx.shadowBlur = 0;
      }
    }
  });
}

export function drawLandmarkMarkers(ctx, w, h, cam, s, t, activeIndex) {
  LANDMARKS.forEach((mark, i) => {
    if (i < activeIndex) return;
    const p = project(cam, mark, w, h);
    if (!p) return;
    const active = i === activeIndex;
    ctx.strokeStyle = active ? '#ffd23e' : 'rgba(160,230,255,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(mark.r * p.s, 12, 130), 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = '700 15px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(mark.name, p.x, p.y - clamp(mark.r * p.s, 12, 130) - 8);
  });
}

// The Kestrel in chase view: a built-looking high-wing tourer, banked and
// pitched with the flight model, prop disc spinning, nav lights blinking.
export function drawAircraft(ctx, w, h, s, t, particles) {
  const cx = w / 2, cy = h * 0.585 - s.pitch * h * 0.16;
  const scaleF = h / 900;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-s.roll * 0.72);
  ctx.scale(scaleF, scaleF);
  const bob = Math.sin(t * 9) * 1.6;
  ctx.translate(0, bob);
  // Tailplane and fin behind the wing.
  poly(ctx, [{ x: -118, y: 66 }, { x: 118, y: 66 }, { x: 88, y: 84 }, { x: -88, y: 84 }], '#c8452c');
  poly(ctx, [{ x: -8, y: 84 }, { x: 10, y: 84 }, { x: 16, y: 8 }, { x: -4, y: 2 }], '#e4572e');
  poly(ctx, [{ x: -4, y: 2 }, { x: 16, y: 8 }, { x: 14, y: 30 }, { x: -2, y: 26 }], '#f2f0e6');
  // Fuselage: shaded tube tapering to the tail.
  const body = ctx.createLinearGradient(-46, 0, 46, 0);
  body.addColorStop(0, '#b8c4cc'); body.addColorStop(0.32, '#f4f6f2'); body.addColorStop(0.62, '#ffffff'); body.addColorStop(1, '#9fb2bc');
  poly(ctx, [
    { x: -44, y: -58 }, { x: 44, y: -58 }, { x: 38, y: 30 }, { x: 15, y: 86 },
    { x: -15, y: 86 }, { x: -38, y: 30 },
  ], body);
  // Sunset cheatline.
  poly(ctx, [{ x: -41, y: 6 }, { x: 41, y: 6 }, { x: 38, y: 24 }, { x: -38, y: 24 }], '#e4572e');
  poly(ctx, [{ x: -40, y: 24 }, { x: 40, y: 24 }, { x: 38, y: 32 }, { x: -38, y: 32 }], '#f2a541');
  // Cabin glass with a sky reflection.
  const glass = ctx.createLinearGradient(0, -66, 0, -6);
  glass.addColorStop(0, '#bfe6f7'); glass.addColorStop(0.5, '#3d7ea6'); glass.addColorStop(1, '#1d4a63');
  poly(ctx, [{ x: -34, y: -62 }, { x: 34, y: -62 }, { x: 38, y: -14 }, { x: -38, y: -14 }], glass);
  ctx.strokeStyle = 'rgba(20,40,55,0.85)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -62); ctx.lineTo(0, -14); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  poly(ctx, [{ x: -30, y: -60 }, { x: -12, y: -60 }, { x: -20, y: -18 }, { x: -34, y: -18 }], 'rgba(255,255,255,0.45)');
  // High wing with dihedral, aileron split and tip tanks.
  const wingL = [{ x: -268, y: -34 }, { x: -34, y: -66 }, { x: -34, y: -30 }, { x: -252, y: -2 }];
  const wingR = wingL.map((p) => ({ x: -p.x, y: p.y }));
  const wg = ctx.createLinearGradient(0, -70, 0, 0);
  wg.addColorStop(0, '#ffffff'); wg.addColorStop(1, '#c3ced4');
  poly(ctx, wingL, wg); poly(ctx, wingR, wg);
  poly(ctx, [{ x: -268, y: -34 }, { x: -196, y: -46 }, { x: -196, y: -18 }, { x: -252, y: -2 }], '#e4572e');
  poly(ctx, [{ x: 268, y: -34 }, { x: 196, y: -46 }, { x: 196, y: -18 }, { x: 252, y: -2 }], '#e4572e');
  ctx.strokeStyle = 'rgba(70,90,105,0.55)'; ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 196, -46); ctx.lineTo(side * 196, -18);
    ctx.moveTo(side * 120, -56); ctx.lineTo(side * 120, -24);
    ctx.stroke();
    // Wing struts.
    ctx.strokeStyle = '#8fa3ad'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(side * 30, 34); ctx.lineTo(side * 128, -30); ctx.stroke();
    ctx.strokeStyle = 'rgba(70,90,105,0.55)'; ctx.lineWidth = 2;
  }
  // Registration on the rear fuselage.
  ctx.fillStyle = '#28455c'; ctx.font = '700 17px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('SKY·K2', 0, 58);
  // Gear legs and wheels when down.
  if (s.gear) {
    ctx.strokeStyle = '#5a6a72'; ctx.lineWidth = 7;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 26, 42); ctx.lineTo(side * 58, 104); ctx.stroke();
      ctx.fillStyle = '#22282c';
      ctx.beginPath(); ctx.ellipse(side * 60, 112, 13, 19, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#cfd8dc';
      ctx.beginPath(); ctx.arc(side * 60, 112, 6, 0, 7); ctx.fill();
    }
  }
  // Nav lights: red port, green starboard, white tail strobe.
  glowDot(ctx, { x: -266, y: -20 }, '#ff3b30', 6);
  glowDot(ctx, { x: 266, y: -20 }, '#2ee66b', 6);
  if (Math.sin(t * 6) > 0.82) glowDot(ctx, { x: 0, y: 88 }, '#ffffff', 7);
  ctx.restore();
  drawContrails(ctx, w, h, s, particles);
}

function drawContrails(ctx, w, h, s, particles) {
  if (!particles) return;
  ctx.save();
  for (const p of particles) {
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.restore();
}

export function drawShadow(ctx, w, h, cam, s) {
  const ground = Math.max(terrainHeight(s.x, s.z), 0);
  const p = project(cam, { x: s.x, y: ground + 1, z: s.z }, w, h);
  if (!p) return;
  const alt = s.y - ground;
  const size = clamp(5200 / (p.z + alt), 6, 90);
  ctx.fillStyle = `rgba(10,30,25,${clamp(0.42 - alt / 1400, 0.05, 0.42)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, size, size * 0.3, -s.roll * 0.4, 0, 7); ctx.fill();
}

export function drawBirds(ctx, w, h, cam, s, t) {
  ctx.strokeStyle = 'rgba(30,45,60,0.8)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 9; i++) {
    const a = t * 0.05 + i * 0.7;
    const bx = s.x + Math.sin(a) * 700 + i * 36;
    const bz = s.z + Math.cos(a) * 700;
    const p = project(cam, { x: bx, y: s.y + 60 + Math.sin(t * 2 + i) * 8, z: bz }, w, h);
    if (!p || p.z > 1600) continue;
    const flap = Math.sin(t * 9 + i * 1.7) * 6;
    const size = clamp(900 / p.z, 3, 15);
    ctx.beginPath();
    ctx.moveTo(p.x - size, p.y + flap * 0.4);
    ctx.quadraticCurveTo(p.x - size * 0.4, p.y - flap, p.x, p.y);
    ctx.quadraticCurveTo(p.x + size * 0.4, p.y - flap, p.x + size, p.y + flap * 0.4);
    ctx.stroke();
  }
}
