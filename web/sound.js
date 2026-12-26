// Four small tunes made on the spot, so there is something real to control. The notes follow the song position,
// which is why seeking and changing speed work exactly as they would with a recording.

const SONGS = [
  { bpm: 88, root: 57, scale: [0, 3, 5, 7, 10], chords: [0, 0, -4, -2], wave: 'triangle', seed: 3, hat: 0.5 },
  { bpm: 112, root: 50, scale: [0, 2, 3, 7, 9], chords: [0, 5, -2, 3], wave: 'sine', seed: 11, hat: 0.9 },
  { bpm: 74, root: 60, scale: [0, 2, 4, 7, 9], chords: [0, -3, 5, -5], wave: 'triangle', seed: 23, hat: 0.2 },
  { bpm: 126, root: 53, scale: [0, 2, 4, 7, 11], chords: [0, 2, -3, -5], wave: 'square', seed: 31, hat: 1 }];
const rand = (n) => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };
/** The notes that begin in step `i` (sixteenths) of a song. Always the same for the same song and step. */
export function notes(track, i) {
  const s = SONGS[track], bar = Math.floor(i / 16), at = i % 16, chord = s.root + s.chords[bar % 4], out = [], phrase = Math.floor(bar / 4) % 3, r = rand(s.seed * 97 + (i % 64) * 3 + phrase * 1009);
  if (at % 4 === 0 ? r < 0.85 : at % 2 === 0 ? r < 0.5 : r < 0.12) out.push({ midi: chord + 12 + s.scale[Math.floor(rand(s.seed + (i % 32) * 7 + phrase * 13) * 5)] + (rand(i % 32) > 0.75 ? 12 : 0), len: 0.5, gain: 0.16, part: 'lead' });
  if (at === 0 || at === 6 || (at === 10 && phrase)) out.push({ midi: chord - 12, len: 0.9, gain: 0.3, part: 'bass' }); if (at === 0) for (const k of [0, 2, 4]) out.push({ midi: chord + s.scale[k], len: 3.2, gain: 0.05, part: 'pad' }); if (at % 4 === 2 && s.hat > 0.3) out.push({ midi: 0, len: 0.04, gain: 0.05 * s.hat, part: 'hat' }); return out;
}
export const stepLength = (track) => 60 / SONGS[track].bpm / 4;

export class Sound {
  constructor() { this.ctx = null; this.next = null; }
  get ready() { return this.ctx?.state === 'running'; }
  async wake() { // must follow a click or key press: browsers do not let pages make sound uninvited
    if (!this.ctx) { const c = this.ctx = new AudioContext(), f = (type, hz) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = hz; return n; }; this.bass = f('lowshelf', 220); this.tone = f('lowpass', 6000); this.out = c.createGain(); this.out.gain.value = 0; const lim = c.createDynamicsCompressor(); this.bass.connect(this.tone).connect(this.out).connect(lim).connect(c.destination); this.hiss = c.createBuffer(1, 4000, c.sampleRate); const d = this.hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    if (this.ctx.state !== 'running') await this.ctx.resume().catch(() => {});
  }
  follow(m) { // called many times a second with the state of the player
    if (!this.ready) return; const c = this.ctx, now = c.currentTime, set = (p, v) => p.setTargetAtTime(v, now, 0.03); set(this.out.gain, m.muted || !m.playing ? 0 : m.volume ** 1.6 * 1.4); set(this.bass.gain, (m.bass - 0.5) * 30); set(this.tone.frequency, 300 * 40 ** m.brightness);
    if (!m.playing) { this.next = null; return; } const step = stepLength(m.track), at = m.position / step; if (this.next === null || this.track !== m.track || Math.abs(this.next - at) > 4) this.next = Math.ceil(at); this.track = m.track;
    while (this.next < at + 0.14 / step * m.speed + 1) { const when = now + ((this.next - at) * step) / m.speed; for (const n of notes(m.track, this.next)) this.#play(n, Math.max(now, when), step * 4 / m.speed, SONGS[m.track].wave); this.next++; }
  }
  #play(n, t, beat, wave) {
    const c = this.ctx, g = c.createGain(), len = Math.max(0.05, n.len * beat); g.connect(this.bass); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(n.gain * (wave === 'square' && n.part === 'lead' ? 0.35 : 1), t + (n.part === 'pad' ? 0.25 : 0.006)); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    if (n.part === 'hat') { const s = c.createBufferSource(); s.buffer = this.hiss; s.connect(g); s.start(t); s.stop(t + len); return; } const o = c.createOscillator(); o.type = n.part === 'lead' ? wave : n.part === 'bass' ? 'sine' : 'triangle'; o.frequency.value = 440 * 2 ** ((n.midi - 69) / 12); o.connect(g); o.start(t); o.stop(t + len + 0.02);
  }
  async chime() { await this.wake(); if (!this.ready) return; const c = this.ctx; [0, 0.22, 0.44, 0.9, 1.12, 1.34].forEach((d, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + d; o.frequency.value = [784, 988, 1175][i % 3]; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.7); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.75); }); }
}
