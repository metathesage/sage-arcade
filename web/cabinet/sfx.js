// Tiny synthesized cabinet sounds. Off by default; the choice is remembered on this device.
"use strict";
const KEY = "sage-arcade-sound-v1";

export class Sfx {
  constructor() {
    this.on = false;
    try { this.on = localStorage.getItem(KEY) === "1"; } catch {}
    this.ctx = null;
  }
  toggle() {
    this.on = !this.on;
    try { localStorage.setItem(KEY, this.on ? "1" : "0"); } catch {}
    if (this.on) this.play("select");
    return this.on;
  }
  ensure() {
    if (!this.on) return null;
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }
  tone(freq, dur, { type = "square", vol = 0.05, slide = 0, delay = 0 } = {}) {
    const ctx = this.ensure(); if (!ctx) return;
    const t0 = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.linearRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  play(name) {
    switch (name) {
      case "blip": return this.tone(720, 0.045, { vol: 0.025 });
      case "select": this.tone(880, 0.06, { vol: 0.035 }); return this.tone(1320, 0.09, { vol: 0.035, delay: 0.06 });
      case "back": return this.tone(520, 0.09, { type: "triangle", vol: 0.05, slide: -180 });
      case "coin": this.tone(988, 0.08, { vol: 0.04 }); return this.tone(1319, 0.38, { vol: 0.04, delay: 0.08 });
      case "power": this.tone(60, 0.6, { type: "sawtooth", vol: 0.03, slide: 40 }); return this.tone(1560, 0.25, { type: "sine", vol: 0.012, delay: 0.05 });
      case "click": return this.tone(180, 0.03, { type: "square", vol: 0.03 });
      case "deny": return this.tone(160, 0.14, { type: "square", vol: 0.03, slide: -40 });
    }
  }
}
