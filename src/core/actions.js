// Everything a drawing is able to do is on this list. A control can only be bound to one of these names, with
// arguments that pass the checks here. Nothing drawn, spoken or suggested by a model is ever run as code.
//
//   takes   'press' for buttons and switches, 'value' for sliders and dials
//   needs   the permission a person must have granted; 'app' is always allowed because it stays on this page
//   range   the natural limits of a value, before any limits the person sets

const int = (lo, hi) => ({ check: (v) => Number.isInteger(v) && v >= lo && v <= hi, say: `a whole number from ${lo} to ${hi}` });
const KEYS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '+', '-', '×', '÷', '=', 'C', 'back'];
const oneOf = (list) => ({ check: (v) => list.includes(v), say: `one of ${list.join(' ')}`, list });

export const ACTIONS = {
  'media.toggle': { say: 'play or pause', takes: 'press', app: 'media', run: ({ media }) => { media.playing = !media.playing; } },
  'media.play': { say: 'play', takes: 'press', app: 'media', run: ({ media }) => { media.playing = true; } },
  'media.pause': { say: 'pause the music', takes: 'press', app: 'media', run: ({ media }) => { media.playing = false; } },
  'media.stop': { say: 'stop and go back to the start', takes: 'press', app: 'media', run: ({ media }) => { media.playing = false; media.position = 0; } },
  'media.next': { say: 'next song', takes: 'press', app: 'media', run: ({ media }) => media.skip(1) },
  'media.previous': { say: 'previous song', takes: 'press', app: 'media', run: ({ media }) => { if (media.position > 4) media.position = 0; else media.skip(-1); } },
  'media.mute': { say: 'mute', takes: 'press', app: 'media', lit: ({ media }) => media.muted, run: ({ media }) => { media.muted = !media.muted; } },
  'media.loop': { say: 'repeat this song', takes: 'press', app: 'media', lit: ({ media }) => media.loop, run: ({ media }) => { media.loop = !media.loop; } },
  'media.volume': { say: 'volume', takes: 'value', app: 'media', range: [0, 100], unit: '%', get: ({ media }) => media.volume * 100, run: ({ media }, v) => { media.volume = v / 100; if (v > 0) media.muted = false; } },
  'media.seek': { say: 'position in the song', takes: 'value', app: 'media', range: [0, 100], unit: '%', get: ({ media, tracks }) => (100 * media.position) / tracks[media.track].length, run: ({ media, tracks }, v) => { media.position = (v / 100) * tracks[media.track].length * 0.999; } },
  'media.speed': { say: 'speed', takes: 'value', app: 'media', range: [50, 200], unit: '%', get: ({ media }) => media.speed * 100, run: ({ media }, v) => { media.speed = v / 100; } },
  'media.bass': { say: 'bass', takes: 'value', app: 'media', range: [0, 100], unit: '%', get: ({ media }) => media.bass * 100, run: ({ media }, v) => { media.bass = v / 100; } },
  'media.brightness': { say: 'brightness of the sound', takes: 'value', app: 'media', range: [0, 100], unit: '%', get: ({ media }) => media.brightness * 100, run: ({ media }, v) => { media.brightness = v / 100; } },

  'timer.start': { say: 'start the timer', takes: 'press', app: 'timer', run: ({ timer }) => timer.start() },
  'timer.pause': { say: 'pause the timer', takes: 'press', app: 'timer', run: ({ timer }) => timer.pause() },
  'timer.toggle': { say: 'start or pause the timer', takes: 'press', app: 'timer', run: ({ timer }) => (timer.running ? timer.pause() : timer.start()) },
  'timer.reset': { say: 'reset the timer', takes: 'press', app: 'timer', run: ({ timer }) => timer.reset() },
  'timer.add': { say: 'add time', takes: 'press', app: 'timer', args: { seconds: int(-3600, 3600) }, fallback: { seconds: 60 }, run: ({ timer }, _, a) => timer.add(a.seconds) },
  'timer.minutes': { say: 'length of the timer', takes: 'value', app: 'timer', range: [0, 60], step: 1, unit: ' min', get: ({ timer }) => timer.set / 60, run: ({ timer }, v) => timer.minutes(v) },

  'calculator.key': { say: 'calculator key', takes: 'press', app: 'calculator', args: { key: oneOf(KEYS) }, run: ({ calculator }, _, a) => calculator.key(a.key) },

  'mac.volume': { say: 'volume of this Mac', takes: 'value', app: 'mac', needs: 'mac.sound', range: [0, 100], step: 1, unit: '%' },
  'mac.mute': { say: 'mute this Mac', takes: 'press', app: 'mac', needs: 'mac.sound' },
  'mac.music.toggle': { say: 'play or pause Apple Music', takes: 'press', app: 'mac', needs: 'mac.music' },
  'mac.music.next': { say: 'next song in Apple Music', takes: 'press', app: 'mac', needs: 'mac.music' },
  'mac.music.previous': { say: 'previous song in Apple Music', takes: 'press', app: 'mac', needs: 'mac.music' },
  'mac.claude': { say: 'open Claude', takes: 'press', app: 'mac', needs: 'mac.claude' },
};
export const PERMISSIONS = { 'mac.sound': 'Change the volume of this Mac and mute it', 'mac.music': 'Play, pause and skip in the Apple Music app', 'mac.claude': 'Open the Claude app' };

export const accepts = (kind) => (kind === 'slider' || kind === 'dial' ? 'value' : 'press');
/** Returns a clean copy of a binding, or throws with a reason a person can act on. */
export function checkBinding(b, kind) {
  if (b === null) return null; if (typeof b !== 'object' || Array.isArray(b)) throw new Error('A binding must be an object.');
  for (const k of Object.keys(b)) if (!['action', 'args', 'range', 'flip'].includes(k)) throw new Error(`A binding cannot contain "${String(k).slice(0, 40)}".`);
  if (typeof b.action !== 'string' || !Object.hasOwn(ACTIONS, b.action)) throw new Error(`There is no action called "${String(b.action).slice(0, 60)}".`); const a = ACTIONS[b.action], out = { action: b.action };
  if (kind && a.takes !== accepts(kind)) throw new Error(`A ${kind} cannot ${a.takes === 'value' ? 'set' : 'do'} "${a.say}".`);
  if (a.args) { const given = b.args ?? a.fallback ?? {}; out.args = {}; for (const k of Object.keys(given)) if (!Object.hasOwn(a.args, k)) throw new Error(`"${a.say}" does not take "${String(k).slice(0, 40)}".`); for (const [k, rule] of Object.entries(a.args)) { if (!rule.check(given[k])) throw new Error(`"${a.say}" needs ${rule.say} for ${k}.`); out.args[k] = given[k]; } } else if (b.args && Object.keys(b.args).length) throw new Error(`"${a.say}" takes no settings.`);
  if (a.takes === 'value') { const [lo, hi] = b.range ?? a.range; if (![lo, hi].every(Number.isFinite) || lo >= hi || lo < a.range[0] || hi > a.range[1]) throw new Error(`"${a.say}" must stay between ${a.range[0]} and ${a.range[1]}.`); out.range = [lo, hi]; if (b.flip !== undefined && typeof b.flip !== 'boolean') throw new Error('"flip" must be true or false.'); if (b.flip) out.flip = true; } else if (b.range !== undefined || b.flip !== undefined) throw new Error(`"${a.say}" has no range.`);
  return out;
}

/**
 * Carries out bound actions. `granted(permission)` is asked every time, and Mac actions go to `mac(action, value)`,
 * which talks to the local server; the server checks again and has its own fixed list.
 */
export class Runner {
  constructor(world, { granted = () => false, mac = null, log = () => {} } = {}) { Object.assign(this, { world, granted, mac, log }); }
  fire(control, value) {
    if (!control || control.enabled === false || !control.binding) return { done: false, why: control?.binding ? 'This control is turned off.' : 'Nothing is connected to this control.' };
    let b; try { b = checkBinding(control.binding, control.kind); } catch (e) { return { done: false, why: e.message }; }
    const a = ACTIONS[b.action]; if (a.needs && !this.granted(a.needs)) return { done: false, why: `Needs your permission: ${PERMISSIONS[a.needs].replace(/^./, (l) => l.toLowerCase())}.`, needs: a.needs };
    let v; if (a.takes === 'value') { if (!Number.isFinite(value)) return { done: false, why: 'No value.' }; let p = Math.max(0, Math.min(1, value)); if (b.flip) p = 1 - p; v = b.range[0] + p * (b.range[1] - b.range[0]); if (a.step) v = Math.round(v / a.step) * a.step; }
    if (a.app === 'mac') { if (!this.mac) return { done: false, why: 'The Mac helper is not running.' }; this.mac(b.action, v); } else a.run(this.world, v, b.args);
    this.log({ control: control.id, label: control.label, action: b.action, ...(v !== undefined && { value: v }), ...(b.args && { args: b.args }) }); return { done: true, value: v };
  }
  /** Where a slider or dial would have to stand to show the present state, from 0 to 1. */
  level(control) { const a = control.binding && ACTIONS[control.binding.action]; if (!a?.get) return null; const [lo, hi] = control.binding.range ?? a.range, p = Math.max(0, Math.min(1, (a.get(this.world) - lo) / (hi - lo))); return control.binding.flip ? 1 - p : p; }
  lit(control) { const a = control.binding && ACTIONS[control.binding.action]; return a?.lit ? a.lit(this.world) : null; }
}
export function describe(b) { if (!b) return 'not connected'; const a = ACTIONS[b.action]; if (b.action === 'calculator.key') return `calculator ${b.args.key === 'back' ? 'delete' : b.args.key}`; if (b.action === 'timer.add') { const s = b.args.seconds, m = Math.abs(s) % 60 === 0; return `${s < 0 ? 'take off' : 'add'} ${m ? Math.abs(s) / 60 : Math.abs(s)} ${m ? 'min' : 's'}`; } const cut = b.range && (b.range[0] !== a.range[0] || b.range[1] !== a.range[1]); return `${a.say}${cut ? `, ${b.range[0]} to ${b.range[1]}${a.unit.trim()}` : ''}${b.flip ? ', reversed' : ''}`; }
