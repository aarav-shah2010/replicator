// The only things Replicator can ask of the Mac itself. Each is a fixed command; the one thing that varies is a
// whole number that has been checked. Permission is held in memory and ends when the server stops.
import { execFile } from 'node:child_process';

const music = (verb) => () => ['-e', `tell application "Music" to ${verb}`];
const SCRIPTS = {
  'mac.volume': ['mac.sound', (v) => ['-e', `set volume output volume ${v}`]],
  'mac.mute': ['mac.sound', () => ['-e', 'set volume output muted not (output muted of (get volume settings))']],
  'mac.music.toggle': ['mac.music', music('playpause')], 'mac.music.next': ['mac.music', music('next track')], 'mac.music.previous': ['mac.music', music('previous track')],
  'mac.claude': ['mac.claude', () => ['-b', 'com.anthropic.claudefordesktop'], '/usr/bin/open'], // by identifier, so nothing else called Claude can take its place
};
export class Mac {
  constructor({ platform = process.platform, exec = (args, cb, program = '/usr/bin/osascript') => execFile(program, args, { timeout: 5000 }, cb) } = {}) { this.ok = platform === 'darwin'; this.exec = exec; this.allowed = new Set(); this.next = null; this.busy = false; }
  allow(permission, on) { if (!Object.values(SCRIPTS).some(([p]) => p === permission)) throw new Error('Unknown permission.'); if (on === true) this.allowed.add(permission); else this.allowed.delete(permission); return [...this.allowed]; }
  run(action, value) {
    if (!this.ok) throw new Error('This only works on a Mac.'); if (!Object.hasOwn(SCRIPTS, String(action))) throw new Error('Unknown action.'); const [permission, script, program] = SCRIPTS[action]; if (!this.allowed.has(permission)) throw new Error('Not allowed yet.');
    if (action === 'mac.volume' && !(Number.isInteger(value) && value >= 0 && value <= 100)) throw new Error('Volume must be a whole number from 0 to 100.');
    if (program) return new Promise((ok, no) => this.exec(script(), (e) => (e ? no(new Error('Claude could not be opened. Is the app installed?')) : ok(true)), program));
    const job = script(value); if (this.busy) { if (action === 'mac.volume') this.next = job; return false; } this.#go(job); return true; // while a slider moves, only the latest value matters
  }
  #go(job) { this.busy = true; this.exec(job, () => { this.busy = false; const n = this.next; this.next = null; if (n) this.#go(n); }); }
}
