// Spoken or typed changes to single controls: "make the slider change the speed", "swap play and next",
// "volume should only go up to 40". Understood by rules, so it works offline and answers at once.

import { ACTIONS, accepts, checkBinding, describe } from './actions.js';
import { guessApp, connect, place } from './interpret.js';

const NUM = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, half: 50 };
const ORD = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, last: -1, '1st': 0, '2nd': 1, '3rd': 2, '4th': 3 };
const SYMBOL = { '▶': 'play', '⏸': 'pause', '⏹': 'stop', '⏭': 'next', '⏮': 'back previous', '+': 'plus', '-': 'minus', '×': 'times', '÷': 'divide', '=': 'equals', '.': 'point' };
const PHRASES = [ // most specific first
  [/\bclaude\b/, 'mac.claude'],
  [/\b(?:apple music|music app)\b.*\bnext|\bnext\b.*\bapple music/, 'mac.music.next'], [/\b(?:apple music|music app)\b.*\b(?:previous|back)|\b(?:previous|back)\b.*\bapple music/, 'mac.music.previous'], [/\bapple music\b/, 'mac.music.toggle'],
  [/\b(?:mac|computer|system|laptop)(?:'s)?\b.*\bvolume|\bvolume\b.*\b(?:mac|computer|system|laptop)/, 'mac.volume'], [/\bmute\b.*\b(?:mac|computer|system|laptop)|\b(?:mac|computer|system|laptop)\b.*\bmute/, 'mac.mute'],
  [/\b(?:start|begin)s? (?:the )?(?:timer|countdown|clock) (?:over|again|afresh)\b/, 'timer.reset'], [/\b(?:start or pause|toggle)\b.*\btimer\b/, 'timer.toggle'], [/\b(?:start|begin|run)\b.*\b(?:timer|countdown|clock)\b/, 'timer.start'], [/\b(?:pause|stop|hold)\b.*\b(?:timer|countdown|clock)\b/, 'timer.pause'], [/\b(?:reset|restart|clear)\b.*\b(?:timer|countdown|clock)\b/, 'timer.reset'],
  [/\b(?:add|take off|remove|subtract)\b.*\b(?:minutes?|seconds?|mins?|secs?|time)\b/, 'timer.add'], [/\b(?:timer(?:'s)? (?:length|time|minutes|duration)|length of the timer|minutes|duration|how long)\b/, 'timer.minutes'],
  [/\b(?:play or pause|play and pause|play pause|play\/pause|toggle (?:the )?(?:music|song|playback))\b/, 'media.toggle'], [/\b(?:next|skip|forward)\b/, 'media.next'], [/\b(?:previous|last song|go back|backwards?|rewind)\b/, 'media.previous'], [/\bstop\b/, 'media.stop'], [/\bpause\b/, 'media.pause'], [/\b(?:un)?mute\b|\bsilence\b/, 'media.mute'], [/\b(?:loop|repeat)\b/, 'media.loop'], [/\b(?:play|start)\b/, 'media.play'],
  [/\b(?:volume|loudness|loud|louder)\b/, 'media.volume'], [/\b(?:speed|tempo|faster|slower|pace)\b/, 'media.speed'], [/\b(?:position|seek|scrub)\b/, 'media.seek'], [/\bbass\b/, 'media.bass'], [/\b(?:brightness|treble|tone|bright)\b/, 'media.brightness']];
const KEYS = [[/\b(?:equals|equal sign)\b|^=$/, '='], [/\b(?:clear|all clear)\b/, 'C'], [/\b(?:plus)\b|^\+$/, '+'], [/\bminus\b|^-$/, '-'], [/\b(?:times|multiply)\b|^[×x*]$/, '×'], [/\b(?:divide|divided by|over)\b|^[÷/]$/, '÷'], [/\b(?:point|dot|decimal)\b/, '.'], [/\b(?:delete|backspace)\b/, 'back']];

const tidy = (s) => String(s).toLowerCase().replace(/[“”"’]/g, (c) => (c === '’' ? "'" : '')).replace(/[!?;]/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\b(?:please|could you|can you|would you|i want|i'd like|just|okay|ok so)\b/g, ' ').replace(/%/g, ' percent ').replace(/\s+/g, ' ').trim();
const numbers = (s) => { const out = []; for (const w of s.split(/[\s-]+/)) { const v = /^-?\d+(?:\.\d+)?$/.test(w) ? Number(w) : NUM[w]; if (v !== undefined) { const p = out.at(-1); if (p?.word && !/\d/.test(w) && p.v >= 20 && p.v < 100 && p.v % 10 === 0 && v > 0 && v < 10) p.v += v; else if (w === 'hundred' && p?.word) p.v *= 100; else out.push({ v, word: !/\d/.test(w) }); } else if (out.length) out.at(-1).word = false; } return out.map((o) => o.v); };

/** Find the control a phrase refers to: by label, kind, order, size or place. */
export function find(phrase, controls) {
  const p = ` ${phrase} `, kinds = /\bslider|\bbar\b|\bfader/.test(p) ? 'slider' : /\bdial|\bknob|\bwheel/.test(p) ? 'dial' : /\bswitch|\btoggle/.test(p) ? 'toggle' : /\bbutton|\bkey\b|\bcircle|\bsquare|\bbox\b|\btriangle/.test(p) ? 'button' : null, round = /\bcircle|\bround/.test(p) ? 'round' : /\bsquare|\bbox\b|\brectang/.test(p) ? 'box' : null;
  const said = (c) => [c.label.toLowerCase(), ...(SYMBOL[c.label] ?? '').split(' '), ...(c.label.length === 1 && /\d/.test(c.label) ? Object.keys(NUM).filter((k) => String(NUM[k]) === c.label) : [])].filter(Boolean);
  let set = controls.map((c) => { let s = 0; for (const l of said(c)) if (l.length > 1 ? new RegExp(`(?<![\\p{L}\\d])${esc(l)}(?![\\p{L}\\d])`, 'u').test(p) : p.includes(` ${l} `)) s = Math.max(s, 4 + l.length / 10); if (kinds) s += c.kind === kinds || (kinds === 'button' && c.kind === 'toggle') ? 2 : -3; if (round) s += c.shape === round ? 1.5 : -1; const at = place(c, controls); for (const w of ['top', 'bottom', 'left', 'right', 'middle', 'centre']) if (new RegExp(`\\b${w}\\b`).test(p.replace(/center/g, 'centre'))) s += at.includes(w) || (w === 'middle' && at.includes('centre')) ? 1.4 : -1.6; return { c, s }; }).filter((k) => k.s > 1.2).sort((a, b) => b.s - a.s);
  if (!set.length) return null; const ord = Object.keys(ORD).find((o) => new RegExp(`\\b${o}\\b`).test(p)); set = set.filter((k) => k.s > set[0].s - 0.05);
  if (/\b(?:big|bigger|biggest|large|largest)\b/.test(p)) set.sort((a, b) => b.c.box.w * b.c.box.h - a.c.box.w * a.c.box.h); else if (/\b(?:small|smaller|smallest|little)\b/.test(p)) set.sort((a, b) => a.c.box.w * a.c.box.h - b.c.box.w * b.c.box.h); else if (ord) { set.sort((a, b) => controls.indexOf(a.c) - controls.indexOf(b.c)); return set.at(ORD[ord])?.c ?? null; } else if (set.length > 1) return { many: set.map((k) => k.c) };
  return set[0].c;
}
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The action a phrase asks for, fitted to the kind of control. */
export function wish(phrase, control, app) {
  const p = phrase.replace(/\b(start|stop|pause|play|reset|skip|mute|add|repeat|loop|clear|control|change|set|adjust|take|toggle|go(?=es))(?:e?s)\b/g, '$1').replace(/^(?:to|be|do|the|a|an|control|controls|change|changes|set|sets|adjust|adjusts)\s+/g, ''), kind = control.kind, n = numbers(p), fit = (b) => { try { return checkBinding(b, kind); } catch { return null; } };
  if (accepts(kind) === 'press') {
    if (app === 'calculator' || /\b(?:calculator|digit|type|enter)\b/.test(p)) { const k = KEYS.find(([re]) => re.test(p))?.[1] ?? (n.length === 1 && n[0] >= 0 && n[0] <= 9 ? String(n[0]) : null); if (k) return fit({ action: 'calculator.key', args: { key: k } }); }
    if (/\b(?:add|take off|remove|subtract)\b/.test(p) && n.length) { const s = /\bsec/.test(p) ? 1 : 60, m = /\b(?:take off|remove|subtract)\b/.test(p) ? -1 : 1; return fit({ action: 'timer.add', args: { seconds: Math.round(n[0] * s * m) } }); }
    if (app === 'timer') { const t = [[/\b(?:start|begin)s? (?:it |again|over|afresh)*\b(?:over|again)\b|\bback to the (?:start|beginning)\b/, 'timer.reset'], [/\bstart or pause\b|\btoggle\b/, 'timer.toggle'], [/\b(?:start|begin|go)\b/, 'timer.start'], [/\b(?:pause|stop)\b/, 'timer.pause'], [/\b(?:reset|restart|clear)\b/, 'timer.reset']].find(([re]) => re.test(p) && !/\b(?:music|song|playback)\b/.test(p)); if (t) return fit({ action: t[1] }); }
  }
  for (const [re, action] of PHRASES) if (re.test(p) && ACTIONS[action].takes === accepts(kind)) { const b = { action }, lim = limits(p, ACTIONS[action]); if (lim) b.range = lim; if (/\b(?:reversed?|backwards?|inverted|flipped|upside down)\b/.test(p) && ACTIONS[action].takes === 'value') b.flip = true; const ok = fit(b); if (ok) return ok; }
  return null;
}
function limits(p, a) {
  if (!a.range) return null; const n = numbers(p); let m = /\b(?:from|between)\b/.test(p) && n.length >= 2 ? [n[0], n[1]] : /\b(?:up to|at most|no more than|maximum|max|not above|never above|limit|cap)\b/.test(p) && n.length ? [a.range[0], n.at(-1)] : /\b(?:at least|minimum|min|not below|never below|no less than)\b/.test(p) && n.length ? [n.at(-1), a.range[1]] : null;
  if (!m) return null; m = [Math.max(a.range[0], Math.min(...m)), Math.min(a.range[1], Math.max(...m))]; return m[0] < m[1] ? m : null;
}

/**
 * Understand one instruction. Returns { say, controls } with changed copies of the controls, { do } for something
 * the page itself must do, or { ask } / { unknown } when it needs to hear more. Never changes its input.
 */
export function command(text, controls, as = null) {
  const t = tidy(text), app = as ?? guessApp(controls), name = (c) => (c.label ? `“${c.label}”` : `the ${place(c, controls)} ${c.kind}`), alter = (c, p) => controls.map((k) => (k.id === c.id ? { ...k, ...p } : k)); if (!t) return { unknown: true };
  if (/^(?:undo|undo that|go back to how it was|never mind)$/.test(t)) return { do: 'undo' }; if (/\b(?:read|scan|look at) (?:the |this )?(?:page|paper|drawing|again)|^(?:start over|rescan|new page|scan again|look again)$/.test(t)) return { do: 'rescan' }; if (/^(?:calibrate|line up my finger)$/.test(t)) return { do: 'calibrate' };
  const get = (p) => { const c = find(p, controls); if (!c) return { ask: `I can't tell which control “${p.trim()}” is.` }; if (c.many) return { ask: `That could be ${c.many.slice(0, 3).map(name).join(' or ')}. Which one?` }; return { c }; }; let m;
  if ((m = /^(?:swap|switch|exchange) (.+?) (?:and|with) (.+)$/.exec(t))) { const a = get(m[1]), b = get(m[2]); if (a.ask || b.ask) return { ask: a.ask ?? b.ask }; if (a.c === b.c) return { ask: 'Those are the same control.' }; if (accepts(a.c.kind) !== accepts(b.c.kind)) return { ask: `${name(a.c)} and ${name(b.c)} work differently, so they can't be swapped.` }; return { say: `Swapped ${name(a.c)} and ${name(b.c)}.`, controls: controls.map((k) => (k.id === a.c.id ? { ...k, binding: b.c.binding } : k.id === b.c.id ? { ...k, binding: a.c.binding } : k)) }; }
  if ((m = /^(?:turn off|disable|switch off|ignore|lock) (.+)$/.exec(t))) { const a = get(m[1]); return a.ask ? a : { say: `${name(a.c)} is off.`, controls: alter(a.c, { enabled: false }) }; }
  if ((m = /^(?:turn on|enable|switch on|unlock|use) (.+?)(?: again)?$/.exec(t))) { const a = get(m[1]); return a.ask ? a : { say: `${name(a.c)} is on.`, controls: alter(a.c, { enabled: true }) }; }
  if ((m = /^(?:rename|call|label) (.+?) (?:to|as) (.+)$/.exec(t)) || (m = /^call (.+?) ((?:\S+ ?){1,3})$/.exec(t))) { const a = get(m[1]); return a.ask ? a : { say: `${name(a.c)} is now called “${m[2].trim().toUpperCase()}”.`, controls: alter(a.c, { label: m[2].trim().toUpperCase().slice(0, 40), sure: 1 }) }; }
  if ((m = /^(?:reverse|flip|invert) (.+)$/.exec(t))) { const a = get(m[1]); if (a.ask) return a; if (accepts(a.c.kind) !== 'value' || !a.c.binding) return { ask: `${name(a.c)} has no direction to reverse.` }; const { flip, ...rest } = a.c.binding; return { say: `${name(a.c)} now runs the other way.`, controls: alter(a.c, { binding: checkBinding(flip ? rest : { ...rest, flip: true }, a.c.kind) }) }; }
  if ((m = /^(?:make me )?hold (?:down )?(.+?) (?:for|by) (a|an|half a|one|two|three|\d+(?:\.\d+)?) seconds?(?: to press(?: it)?)?$/.exec(t))) { const a = get(m[1]), sec = { a: 1, an: 1, 'half a': 0.5, one: 1, two: 2, three: 3 }[m[2]] ?? Number(m[2]); if (a.ask) return a; if (!(sec >= 0.2 && sec <= 3)) return { ask: 'A hold can be between 0.2 and 3 seconds.' }; return { say: `Hold ${name(a.c)} for ${sec} second${sec === 1 ? '' : 's'} to press it.`, controls: alter(a.c, { hold: Math.round(sec * 1000) }) }; }
  if ((m = /^(.+?) (?:should|must) (?:need|take|be held|be held for|hold for) (?:a )?(longer|shorter|long|short)/.exec(t)) || (m = /^make (.+?) (harder|easier) to press$/.exec(t))) { const a = get(m[1]); return a.ask ? a : /long|hard/.test(m[2]) ? { say: `Hold ${name(a.c)} for a second to press it.`, controls: alter(a.c, { hold: 1000 }) } : { say: `${name(a.c)} answers faster now.`, controls: alter(a.c, { hold: 230 }) }; }
  // Otherwise: something that names a control, then a verb, then what it should do.
  const said = t.replace(/^(?:make|let|have|set|connect|change|bind|limit|keep|use) /, ''), words = said.split(' '), at = words.findIndex((w, i) => i > 0 && VERB.test(w) && !(get(words.slice(0, i).join(' ')).ask && get(words.slice(0, i + 1).join(' ')).c));
  if (at > 0) {
    const a = get(words.slice(0, at).join(' ')), verb = words.slice(at).join(' '); if (a.ask) return a; const c = a.c, b = wish(verb.replace(/^(?:should|must|will|shall|can|now) (?:now )?/, ''), c, app); if (b) return { say: `${name(c)} is now: ${describe(b)}.`, controls: alter(c, { binding: b, enabled: true }) };
    if (c.binding && accepts(c.kind) === 'value') { const lim = limits(`${/\bonly\b/.test(verb) && !/from|between|least/.test(verb) ? 'up to ' : ''}${verb}`, ACTIONS[c.binding.action]); if (lim) return { say: `${name(c)} now goes from ${lim[0]} to ${lim[1]}${(ACTIONS[c.binding.action].unit ?? '').trimEnd()}.`, controls: alter(c, { binding: checkBinding({ ...c.binding, range: lim }, c.kind) }) }; }
    return { unknown: true, control: c.id, ask: `I found ${name(c)}, but I don't know how to make it do that.` };
  }
  return { unknown: true, ask: 'Try something like “make the slider change the speed” or “swap play and next”.' };
}

const VERB = /^(?:should|must|will|shall|can|now|to|do|does|is|be|only|controls?|changes?|adjusts?|sets?|goes|go|starts?|stops?|adds?|plays?|pauses?|skips?|mutes?|resets?|repeats?|loops?|takes?|clears?|types?|runs?|opens?|launch(?:es)?|toggles?|between|from|into)$/;

/** A description of the whole page: general sense first, then any sentence that names a control. */
export function describePage(words, controls) {
  let next = controls.map((c) => ({ ...c })); const { app, bindings } = connect(next, words); next = next.map((c) => ({ ...c, binding: bindings[c.id] })); const heard = [];
  for (const s of words.split(/[.;\n]|,? and then |, (?=(?:the|make|let)\b)| and (?=(?:the|make|let)\b)/i).map((x) => x.trim()).filter(Boolean)) { const r = command(s, next, app); if (r.controls) { next = r.controls; heard.push(r.say); } }
  return { app, controls: next, heard };
}
