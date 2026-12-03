// An original chiptune loop, synthesized live (no audio files): pulse lead, pulse arpeggio,
// triangle bass and noise hats, the way 80s arcade boards made music. A minor, 112 BPM, 16 bars.
"use strict";
const KEY = "sage-arcade-music-v1";
const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI note -> Hz

// chords per bar (root, third, fifth as MIDI); Am F C G | Am F G E | F G Em Am | Dm G C E
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59],
  [53, 57, 60], [55, 59, 62], [52, 55, 59], [57, 60, 64], [50, 53, 57], [55, 59, 62], [48, 52, 55], [52, 56, 59]];
// lead: 16 sixteenth-steps per bar, 0 = rest, -1 = hold
const LEAD = [
  [76, -1, 0, 72, 0, 76, -1, 79, -1, -1, 77, -1, 76, -1, 72, 0],
  [77, -1, 0, 72, 0, 77, -1, 81, -1, -1, 79, -1, 77, -1, 76, 0],
  [79, -1, -1, 76, 0, 72, -1, 76, 79, -1, 84, -1, 83, -1, 79, 0],
  [79, -1, 77, -1, 76, -1, 74, -1, 71, -1, -1, -1, 74, -1, 79, 0],
  [76, -1, 0, 72, 0, 76, -1, 79, -1, -1, 77, -1, 76, -1, 72, 0],
  [77, -1, 0, 72, 0, 77, -1, 81, -1, -1, 79, -1, 77, -1, 76, 0],
  [74, -1, 79, -1, 83, -1, 86, -1, 83, -1, 79, -1, 74, -1, 71, 0],
  [76, -1, -1, -1, 80, -1, -1, -1, 83, -1, -1, -1, 80, -1, 76, 0],
  [81, -1, 0, 77, 0, 72, -1, 77, 81, -1, 84, -1, 81, -1, 77, 0],
  [83, -1, 0, 79, 0, 74, -1, 79, 83, -1, 86, -1, 83, -1, 79, 0],
  [79, -1, 76, -1, 71, -1, 76, -1, 79, -1, 83, -1, 79, -1, 76, 0],
  [81, -1, -1, -1, 76, -1, 72, -1, 69, -1, -1, -1, 72, -1, 76, 0],
  [77, -1, 74, -1, 69, -1, 74, -1, 77, -1, 81, -1, 77, -1, 74, 0],
  [79, -1, 83, -1, 86, -1, 83, -1, 79, -1, 74, -1, 71, -1, 74, 0],
  [76, -1, 79, -1, 84, -1, -1, -1, 83, -1, 79, -1, 76, -1, 72, 0],
  [80, -1, -1, -1, 76, -1, -1, -1, 71, -1, 74, -1, 76, -1, -1, 0],
];

export class Music {
  constructor() {
    this.on = false;
    try { const v = localStorage.getItem(KEY); this.on = v === null ? true : v === "1"; } catch { this.on = true; }
    this.ctx = null; this.playing = false; this.step = 0; this.next = 0; this.timer = null;
    this.level = 0; // 0..1, recent loudness for the LEDs
  }
  setup() {
    if (this.ctx) return true;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return false; }
    const c = this.ctx;
    this.out = c.createGain(); this.out.gain.value = 0;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 6500;
    this.out.connect(lp); lp.connect(c.destination);
    // 25% pulse
    const real = new Float32Array(32), imag = new Float32Array(32);
    for (let k = 1; k < 32; k++) imag[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25);
    this.pulse = c.createPeriodicWave(real, imag);
    const len = c.sampleRate * 0.25, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    return true;
  }
  voice(type, freq, t, dur, vol) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    if (type === "pulse") o.setPeriodicWave(this.pulse); else o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.setValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  hat(t, vol) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = "highpass"; f.frequency.value = 7000;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(this.out); s.start(t); s.stop(t + 0.06);
  }
  schedule() {
    const c = this.ctx, spb = 60 / 112 / 4; // seconds per sixteenth
    while (this.next < c.currentTime + 0.12) {
      const bar = Math.floor(this.step / 16) % 16, s = this.step % 16, t = this.next, ch = CHORDS[bar];
      // bass: root on 1 and the "and" of 2, octave pops
      if (s % 4 === 0) this.voice("triangle", N(ch[0] - 12 + (s === 8 ? 12 : 0)), t, spb * 3, 0.22);
      // arpeggio
      this.voice("pulse", N(ch[s % 3] + 12), t, spb * 0.9, 0.028);
      // lead
      const n = LEAD[bar][s];
      if (n > 0) { let hold = 1; while (s + hold < 16 && LEAD[bar][s + hold] === -1) hold++; this.voice("pulse", N(n), t, spb * hold * 0.95, 0.055); this.level = 1; }
      if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.05 : 0.025);
      this.next += spb; this.step++;
    }
  }
  start() {
    if (!this.on || this.playing || !this.setup()) return;
    if (this.ctx.state === "suspended") this.ctx.resume();
    this.playing = true; this.next = this.ctx.currentTime + 0.05;
    this.out.gain.cancelScheduledValues(this.ctx.currentTime);
    this.out.gain.setValueAtTime(this.out.gain.value, this.ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(0.55, this.ctx.currentTime + 1.2);
    this.timer = setInterval(() => this.schedule(), 25);
  }
  stop() {
    if (!this.playing) return;
    this.playing = false; clearInterval(this.timer);
    const t = this.ctx.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(this.out.gain.value, t); this.out.gain.linearRampToValueAtTime(0, t + 0.4);
  }
  toggle() {
    this.on = !this.on;
    try { localStorage.setItem(KEY, this.on ? "1" : "0"); } catch {}
    if (this.on) this.start(); else this.stop();
    return this.on;
  }
  tick(dt) { this.level = Math.max(0, this.level - dt * 3); return this.playing ? this.level : 0; }
}
