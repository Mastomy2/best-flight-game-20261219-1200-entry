// HUD and cockpit instruments: compass tape, speed and altitude tapes,
// attitude, mission card, fuel and damage, plus the lit six-pack panel
// for the cockpit camera.

import { clamp, headingDeg } from './flight.js';
import { compassName, terrainHeight } from './world.js';

const INK = '#eaf6ff';
const PANEL = 'rgba(10,26,40,0.62)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(140,210,255,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
}

export function drawHud(ctx, w, h, s, mission, targets, view = 'chase') {
  const knots = s.speed * 1.944;
  const altFt = s.y * 3.281;
  const agl = Math.max(0, s.y - Math.max(terrainHeight(s.x, s.z), 0));
  drawCompass(ctx, w, s);
  if (view === 'chase') {
    drawTape(ctx, 26, h * 0.3, h * 0.4, knots, 20, 'KT', '#7ce7ff');
    drawTape(ctx, w - 86, h * 0.3, h * 0.4, altFt, 200, 'FT', '#ffd23e');
  }
  drawReticle(ctx, w, h, s);
  // Mission card, top-left.
  panel(ctx, 22, 22, 330, 118);
  ctx.fillStyle = '#ffd23e'; ctx.font = '800 21px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(mission.name.toUpperCase(), 40, 54);
  ctx.fillStyle = INK; ctx.font = '600 16px system-ui, sans-serif';
  const target = targets[s.objective];
  ctx.fillText(target ? `Next: ${target.name}` : 'Land at Ternfield, runway 36', 40, 82);
  ctx.fillText(`Objective ${Math.min(s.objective + (target ? 1 : 0), targets.length)}/${targets.length}   Score ${s.score}`, 40, 108);
  if (target) {
    const dist = Math.hypot(s.x - target.x, s.z - target.z);
    ctx.fillStyle = '#9fd8f2';
    ctx.fillText(`${(dist / 1000).toFixed(1)} km · steer ${steerHint(s, target)}`, 40, 130);
  }
  // Big readouts under the compass: altitude, speed, heading always legible.
  panel(ctx, w / 2 - 255, 64, 510, 52);
  ctx.textAlign = 'center'; ctx.fillStyle = INK;
  ctx.font = '800 27px system-ui, sans-serif';
  ctx.fillText(`${Math.round(knots)} KT`, w / 2 - 160, 100);
  ctx.fillText(`${Math.round(altFt).toLocaleString('en-US')} FT`, w / 2, 100);
  const hdg = Math.round(headingDeg(s));
  ctx.fillText(`${String(hdg).padStart(3, '0')}° ${compassName(hdg)}`, w / 2 + 165, 100);
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = '#9fd8f2';
  ctx.fillText('SPEED', w / 2 - 160, 78); ctx.fillText('ALTITUDE', w / 2, 78); ctx.fillText('HEADING', w / 2 + 165, 78);
  if (view !== 'chase') { drawMessageBanner(ctx, w, h, s); drawWarnings(ctx, w, h, s, agl); return; }
  // Bottom-left systems: throttle, fuel, damage, gear/flaps lamps.
  panel(ctx, 22, h - 150, 300, 128);
  bar(ctx, 40, h - 122, 190, 'THR', s.throttle, '#7ce7ff');
  bar(ctx, 40, h - 92, 190, 'FUEL', s.fuel / 100, s.fuel < 22 ? '#ff5a4e' : '#8be26b');
  bar(ctx, 40, h - 62, 190, 'HULL', 1 - s.damage / 100, s.damage > 55 ? '#ff5a4e' : '#ffd23e');
  lamp(ctx, 252, h - 116, 'GEAR', s.gear, '#8be26b');
  lamp(ctx, 252, h - 86, 'FLAP', s.flaps > 0, '#ffd23e');
  lamp(ctx, 252, h - 56, 'STALL', s.stalled, '#ff5a4e');
  // Bottom-right: AGL, VSI, clock, G.
  panel(ctx, w - 272, h - 150, 250, 128);
  ctx.fillStyle = INK; ctx.font = '700 19px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(`AGL ${Math.round(agl * 3.281)} ft`, w - 250, h - 112);
  ctx.fillText(`VSI ${s.vsi >= 0 ? '+' : ''}${Math.round(s.vsi * 197)} fpm`, w - 250, h - 80);
  ctx.fillText(`Time ${formatTime(s.time)} · ${s.gForce.toFixed(1)} G`, w - 250, h - 48);
  drawMessageBanner(ctx, w, h, s);
  drawWarnings(ctx, w, h, s, agl);
  drawMinimap(ctx, w, h, s, targets);
}

function drawMessageBanner(ctx, w, h, s) {
  if (s.messageT <= 0 || !s.message) return;
  ctx.textAlign = 'center';
  ctx.font = '800 29px system-ui, sans-serif';
  const tw = Math.min(w - 340, ctx.measureText(s.message).width + 56);
  ctx.fillStyle = 'rgba(8,24,38,0.62)';
  ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, h * 0.2, tw, 52, 14); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(s.message, w / 2, h * 0.2 + 36, tw - 36);
}

function steerHint(s, target) {
  const bearing = Math.atan2(target.x - s.x, target.z - s.z);
  let diff = bearing - s.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  if (Math.abs(diff) < 0.14) return 'straight ahead';
  return diff > 0 ? `right ${Math.round(diff * 57.3)}°` : `left ${Math.round(-diff * 57.3)}°`;
}

function drawCompass(ctx, w, s) {
  const cx = w / 2, y = 22, width = 520;
  panel(ctx, cx - width / 2, y, width, 38);
  const hdg = headingDeg(s);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - width / 2, y, width, 38, 12); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * 4.2;
    if (deg % 30 === 0) {
      ctx.fillStyle = deg % 90 === 0 ? '#ffd23e' : INK;
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.fillText(deg % 90 === 0 ? compassName(deg) : String(deg / 10), x, y + 27);
    } else {
      ctx.fillStyle = 'rgba(220,240,255,0.7)';
      ctx.fillRect(x - 1, y + 22, 2, 9);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(cx - 9, y); ctx.lineTo(cx + 9, y); ctx.lineTo(cx, y + 13); ctx.fill();
}

function drawTape(ctx, x, y, height, value, step, unit, colour) {
  panel(ctx, x, y, 60, height);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, 60, height, 12); ctx.clip();
  ctx.textAlign = 'center';
  const pxPer = height / (step * 6);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const yy = y + height / 2 - (v - value) * pxPer;
    ctx.fillStyle = 'rgba(220,240,255,0.85)';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(String(v), x + 30, yy + 5);
    ctx.fillRect(x + 4, yy - 1, 10, 2); ctx.fillRect(x + 46, yy - 1, 10, 2);
  }
  ctx.restore();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x - 4, y + height / 2 - 17, 68, 34, 8); ctx.fill();
  ctx.fillStyle = '#0a2233'; ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(value)}`, x + 30, y + height / 2 + 7);
  ctx.fillStyle = colour; ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(unit, x + 30, y - 8);
}

function drawReticle(ctx, w, h, s) {
  const cx = w / 2, cy = h / 2;
  ctx.strokeStyle = 'rgba(124,231,255,0.9)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 44, cy); ctx.lineTo(cx - 24, cy);
  ctx.moveTo(cx + 24, cy); ctx.lineTo(cx + 44, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 24);
  ctx.stroke();
  // Flight-path marker drifts with pitch and roll.
  const fx = cx + Math.sin(s.roll) * 60;
  const fy = cy - s.pitch * 260 + clamp(-s.vsi, -14, 14) * 2.2;
  ctx.strokeStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(fx, fy, 9, 0, 7); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(fx - 24, fy); ctx.lineTo(fx - 10, fy);
  ctx.moveTo(fx + 10, fy); ctx.lineTo(fx + 24, fy);
  ctx.moveTo(fx, fy - 14); ctx.lineTo(fx, fy - 9);
  ctx.stroke();
}

function bar(ctx, x, y, width, label, frac, colour) {
  ctx.fillStyle = INK; ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y + 5);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(x + 52, y - 8, width - 52, 15, 7); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x + 52, y - 8, Math.max(6, (width - 52) * clamp(frac, 0, 1)), 15, 7); ctx.fill();
}

function lamp(ctx, x, y, label, on, colour) {
  ctx.beginPath(); ctx.arc(x, y, 8, 0, 7);
  ctx.fillStyle = on ? colour : 'rgba(255,255,255,0.18)';
  if (on) { ctx.shadowColor = colour; ctx.shadowBlur = 12; }
  ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = INK; ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText(label, x + 14, y + 5);
}

function drawWarnings(ctx, w, h, s, agl) {
  const warnings = [];
  if (s.stalled) warnings.push('STALL — nose down, add power');
  if (agl < 90 && s.vsi < -6 && s.speed > 30) warnings.push('PULL UP');
  if (s.fuel < 18 && s.fuel > 0) warnings.push('LOW FUEL');
  if (s.fuel <= 0) warnings.push('ENGINE OUT — glide home');
  if (!warnings.length) return;
  ctx.textAlign = 'center'; ctx.font = '800 25px system-ui, sans-serif';
  warnings.forEach((text, i) => {
    const y = h * 0.72 + i * 38;
    const tw = ctx.measureText(text).width + 48;
    ctx.fillStyle = 'rgba(120,18,10,0.72)';
    ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, y - 28, tw, 40, 10); ctx.fill();
    ctx.fillStyle = '#ffe2dc'; ctx.fillText(text, w / 2, y);
  });
}

function drawMinimap(ctx, w, h, s, targets) {
  const size = 156, x = w - size - 112, y = 140;
  panel(ctx, x, y, size, size, 16);
  const scaleF = size / 11500;
  const mx = (wx) => x + size / 2 + (wx - s.x) * scaleF;
  const my = (wz) => y + size / 2 - (wz - s.z) * scaleF;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 16); ctx.clip();
  ctx.fillStyle = 'rgba(36,113,159,0.55)'; ctx.fillRect(x, y, size, size);
  // Island blobs from the same peaks the terrain uses, roughly.
  ctx.fillStyle = 'rgba(96,168,92,0.9)';
  for (const [px, pz, r] of [[0, 0, 1500], [2600, 2400, 1700], [-2900, 2600, 1500], [3400, -1800, 1400], [-3400, -2200, 1600], [600, 4300, 1800]]) {
    ctx.beginPath(); ctx.arc(mx(px), my(pz), r * scaleF, 0, 7); ctx.fill();
  }
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mx(0), my(-460)); ctx.lineTo(mx(0), my(460)); ctx.stroke();
  targets.forEach((t, i) => {
    if (i < s.objective) return;
    ctx.fillStyle = i === s.objective ? '#ffd23e' : '#7ce7ff';
    ctx.beginPath(); ctx.arc(mx(t.x), my(t.z), i === s.objective ? 6 : 4, 0, 7); ctx.fill();
  });
  // Aircraft arrow.
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(s.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 9); ctx.lineTo(0, 4); ctx.lineTo(-7, 9); ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ARCHIPELAGO', x + size / 2, y + size + 18);
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60), ss = Math.floor(sec % 60);
  return `${m}:${String(ss).padStart(2, '0')}`;
}

// Cockpit: glareshield, lit six-pack gauges, yoke and the nose ahead.
export function drawCockpit(ctx, w, h, s, t) {
  // Windshield pillars and nose cowl.
  ctx.fillStyle = '#26313a';
  ctx.beginPath();
  ctx.moveTo(0, h); ctx.lineTo(0, h * 0.34); ctx.lineTo(w * 0.16, h * 0.52); ctx.lineTo(w * 0.2, h); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, h); ctx.lineTo(w, h * 0.34); ctx.lineTo(w * 0.84, h * 0.52); ctx.lineTo(w * 0.8, h); ctx.fill();
  const cowl = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.78);
  cowl.addColorStop(0, '#f4f6f2'); cowl.addColorStop(1, '#aebbc2');
  ctx.fillStyle = cowl;
  ctx.beginPath();
  ctx.moveTo(w * 0.34, h * 0.72); ctx.quadraticCurveTo(w / 2, h * 0.56, w * 0.66, h * 0.72);
  ctx.lineTo(w * 0.7, h * 0.8); ctx.lineTo(w * 0.3, h * 0.8); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(w * 0.485, h * 0.6, w * 0.03, h * 0.16);
  // Spinning prop disc over the cowl.
  ctx.save();
  ctx.translate(w / 2, h * 0.635);
  ctx.fillStyle = 'rgba(30,40,48,0.16)';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.155, h * 0.19, 0, 0, 7); ctx.fill();
  ctx.rotate(t * 46);
  ctx.fillStyle = 'rgba(24,32,38,0.5)';
  for (let i = 0; i < 3; i++) {
    ctx.rotate(Math.PI * 2 / 3);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.1, 9, h * 0.1, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = '#39434a';
  ctx.beginPath(); ctx.arc(w / 2, h * 0.635, 15, 0, 7); ctx.fill();
  // Instrument panel.
  const py = h * 0.74;
  const panelGrad = ctx.createLinearGradient(0, py, 0, h);
  panelGrad.addColorStop(0, '#2b3944'); panelGrad.addColorStop(1, '#141e26');
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(w * 0.06, h); ctx.lineTo(w * 0.1, py); ctx.lineTo(w * 0.9, py); ctx.lineTo(w * 0.94, h); ctx.fill();
  ctx.fillStyle = '#10181f'; ctx.fillRect(w * 0.1, py, w * 0.8, 10);
  const knots = s.speed * 1.944, altFt = s.y * 3.281;
  const gy = py + h * 0.085, gr = h * 0.062;
  gauge(ctx, w * 0.24, gy, gr, 'AIRSPEED KT', knots / 220, Math.round(knots));
  drawAttitude(ctx, w * 0.375, gy, gr, s);
  gauge(ctx, w * 0.51, gy, gr, 'ALTIMETER FT', (altFt % 1000) / 1000, Math.round(altFt).toLocaleString('en-US'));
  gauge(ctx, w * 0.645, gy, gr, 'HEADING', headingDeg(s) / 360, `${String(Math.round(headingDeg(s))).padStart(3, '0')}°`);
  gauge(ctx, w * 0.78, gy, gr, 'RPM x100', s.throttle, Math.round(650 + s.throttle * 1950));
  // Lower row: fuel, VSI, gear lamps, radio stack glow.
  gauge(ctx, w * 0.24, gy + h * 0.145, gr * 0.78, 'FUEL', s.fuel / 100, `${Math.round(s.fuel)}%`);
  gauge(ctx, w * 0.375, gy + h * 0.145, gr * 0.78, 'VSI FPM', clamp(0.5 + s.vsi / 40, 0, 1), Math.round(s.vsi * 197));
  ctx.fillStyle = '#0d2b1e'; ctx.beginPath(); ctx.roundRect(w * 0.47, gy + h * 0.1, w * 0.17, h * 0.085, 8); ctx.fill();
  ctx.fillStyle = '#57ff9a'; ctx.font = `700 ${Math.round(h * 0.026)}px ui-monospace, monospace`; ctx.textAlign = 'left';
  ctx.fillText('TERN 118.70', w * 0.485, gy + h * 0.135);
  ctx.fillText(`XPDR 1200`, w * 0.485, gy + h * 0.172);
  lamp(ctx, w * 0.7, gy + h * 0.12, 'GEAR DOWN', s.gear, '#8be26b');
  lamp(ctx, w * 0.7, gy + h * 0.165, 'FLAPS', s.flaps > 0, '#ffd23e');
  // Yoke, turning with roll input.
  ctx.save();
  ctx.translate(w * 0.375, h * 0.985);
  ctx.rotate(-s.roll * 0.55);
  ctx.strokeStyle = '#1c262e'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.075, -h * 0.055); ctx.quadraticCurveTo(0, -h * 0.1, w * 0.075, -h * 0.055); ctx.stroke();
  ctx.strokeStyle = '#39434a'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-w * 0.075, -h * 0.055); ctx.quadraticCurveTo(0, -h * 0.1, w * 0.075, -h * 0.055); ctx.stroke();
  ctx.restore();
}

function gauge(ctx, x, y, r, label, frac, value) {
  ctx.save();
  ctx.shadowColor = 'rgba(255,190,90,0.55)'; ctx.shadowBlur = 16;
  ctx.fillStyle = '#10181f';
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#5a6a72'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = i > 8 ? '#ff5a4e' : '#cfe6f2'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
    ctx.lineTo(x + Math.cos(a) * r * 0.94, y + Math.sin(a) * r * 0.94);
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffb52e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * r * 0.78, y + Math.sin(na) * r * 0.78); ctx.stroke();
  ctx.fillStyle = '#eaf6ff'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `800 ${Math.round(r * 0.34)}px system-ui, sans-serif`;
  ctx.fillText(String(value), x, y + r * 0.52);
  ctx.fillStyle = '#9fd8f2'; ctx.font = `700 ${Math.round(r * 0.21)}px system-ui, sans-serif`;
  ctx.fillText(label, x, y - r * 0.42);
}

function drawAttitude(ctx, x, y, r, s) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.translate(x, y); ctx.rotate(s.roll);
  const off = s.pitch * r * 1.5;
  ctx.fillStyle = '#3d8fc4'; ctx.fillRect(-r, -r + off, r * 2, r);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r, off, r * 2, r);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r, off - 1.5, r * 2, 3);
  ctx.restore();
  ctx.strokeStyle = '#5a6a72'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.55, y);
  ctx.stroke();
  ctx.fillStyle = '#9fd8f2'; ctx.font = `700 ${Math.round(r * 0.21)}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('ATTITUDE', x, y - r * 0.66);
}
