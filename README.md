# Replicator

> **Live Demo:** [aarav-replicator.vercel.app](https://aarav-replicator.vercel.app) — Live interactive paper-UI demo


Draw buttons and sliders on paper. Point at them, and they work.

Replicator watches a sheet of paper through a camera, works out what you drew, and lets you operate it with a finger or a pen. A page with ▶, a line called VOLUME and a box called MUTE becomes a music player. Say “make the dial change the speed”, and it does.

It runs entirely on your computer. There is nothing to install besides Node.

## Try it

You need [Node](https://nodejs.org) 22 or later and a current browser.

```bash
npm start
```

Open <http://127.0.0.1:4181>. You start with a **practice page**: a pretend camera looks at a drawn sheet, and your mouse moves a pretend hand. Rest the pointer on a button for a moment to press it. Rest on a slider to take hold of it, then move.

Choose **Blank, I'll draw** to draw your own page with the mouse, or **My camera** to use real paper. [Drawing a page that works](docs/DRAWING.md) has the few rules that matter.

## What it can do

- Recognise buttons, switches, sliders, dials and their labels, whichever way up the page is
- Follow the page while it moves, and carry on after it has been covered or lost
- Follow a finger or a pen, and act only when you hold still on purpose
- Operate a music player that makes its own music, a timer and a calculator
- Change what any control does from a typed or spoken sentence, and undo it
- Show a live copy of your page, and the exact data behind it
- With your permission, change this Mac's volume and control the Music app

## Optional extras

| Extra | What it adds | How |
|---|---|---|
| Ollama with a small model | Suggests what unusual controls should do | Start Ollama. Replicator finds a model, or set `REPLICATOR_MODEL` |
| Word reader for macOS | Reads words outside the built-in list | `npm run helper` (needs Xcode's command line tools) |
| Speech | Speak instead of typing | A browser that can recognise speech on the device |

## How well it works

Measured with simulated pages, hands, light and cameras that were not used during development. See [the full results](docs/EVALUATION.md).

| Measured | Result |
|---|---|
| Drawn controls found | 776 of 777 (99.9%) |
| Right kind of control | 776 of 777 (99.9%) |
| Label read exactly | 761 of 777 (97.9%) |
| Fingertip error | 1.3 mm typical, 2.5 mm for the worst 1 in 20 |
| Intended actions that worked | 152 of 152 (100.0%) |
| Accidental actions | 0 in 4.5 minutes of use |
| Time to study one picture | 41 ms typical, 63 ms for the slowest 1 in 20 |

**It has not yet been measured with a real camera, real handwriting or a real hand.** Expect lower numbers there, and please report what goes wrong.

## Limits worth knowing

- One camera cannot feel a touch. You hold still to press, and move away before pressing the same button again.
- Read the page with your hands off it, and keep all four corners in view.
- The built-in reader knows block capitals, digits, common signs and about fifty control words. Joined-up handwriting will not work.
- Do not use it for anything where a missed or accidental press matters.

## Safety

A drawing can only choose from a [fixed list of actions](src/core/actions.js). Nothing drawn, spoken or suggested by a model is ever run as code. The camera and microphone start only when you ask, and nothing leaves your computer. [More](docs/SAFETY.md)

## Working on it

```bash
npm test
```

```bash
npm run bench
```

The tests use the pretend camera and take about a minute. The benchmark takes a few. [How it works](docs/ARCHITECTURE.md) explains the parts, and [What this builds on](docs/RESEARCH.md) the ideas behind them.

There are no dependencies. Please keep it that way unless something truly needs one.

## Licence

[MIT](LICENSE)

---

Author: [Aarav Shah](https://github.com/aarav-shah2010) (`aarav-shah2010`)
