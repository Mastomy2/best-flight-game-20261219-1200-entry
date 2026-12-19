// Synthesised sound: engine hum tracking throttle, wind with airspeed,
// a chime for each objective and a thump for the touchdown. No audio files.

export function makeAudio() {
  let ctx = null, engineOsc = null, engineGain = null, windGain = null;
  function start() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    // Wind: looping filtered noise.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 900; windFilter.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
  }
  function update(s, flying) {
    if (!ctx) return;
    const t = ctx.currentTime;
    engineOsc.frequency.setTargetAtTime(52 + s.throttle * 88, t, 0.08);
    engineGain.gain.setTargetAtTime(flying && s.fuel > 0 ? 0.028 + s.throttle * 0.05 : 0, t, 0.1);
    windGain.gain.setTargetAtTime(flying ? Math.min(0.09, s.speed / 1400) : 0, t, 0.15);
  }
  function chime() {
    if (!ctx) return;
    [880, 1318].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine'; osc.frequency.value = freq;
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.13;
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.55);
    });
  }
  function thump(hard) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 64 : 92, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(34, ctx.currentTime + 0.32);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(hard ? 0.4 : 0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.4);
  }
  return { start, update, chime, thump };
}
