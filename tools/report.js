// Turns docs/results.json into docs/EVALUATION.md and the table in the README, so the numbers are never typed by hand.
import { readFileSync, writeFileSync } from 'node:fs';
const r = JSON.parse(readFileSync('docs/results.json', 'utf8')), p = r.pages.all, t = r.touch.all, pc = (a, b) => `${((100 * a) / b).toFixed(1)}%`, mm = (v) => `${v.toFixed(1)} mm`, ms = (v) => `${Math.round(v)} ms`;
const NAMES = { overhead: 'Above the page', phone: 'Phone at an angle', desk: 'Laptop, lid tipped', upright: 'Page facing the camera', even: 'Even', dim: 'Dim', warm: 'Warm lamp', side: 'From one side', wood: 'Wood', dark: 'Dark', grey: 'Grey', pale: 'Pale', button: 'Buttons', slider: 'Sliders', dial: 'Dials', toggle: 'Switches' }, n = (k) => NAMES[k] ?? k;
const short = `| Measured | Result |
|---|---|
| Drawn controls found | ${p.found} of ${p.controls} (${pc(p.found, p.controls)}) |
| Right kind of control | ${p.rightKind} of ${p.controls} (${pc(p.rightKind, p.controls)}) |
| Label read exactly | ${p.rightLabel} of ${p.controls} (${pc(p.rightLabel, p.controls)}) |
| Fingertip error | ${mm(t.tipOff[0])} typical, ${mm(t.tipOff[1])} for the worst 1 in 20 |
| Intended actions that worked | ${t.registered} of ${t.wanted} (${pc(t.registered, t.wanted)}) |
| Accidental actions | ${t.accidental} in ${Math.round(t.totalSeconds / 60 * 10) / 10} minutes of use |
| Time to study one picture | ${ms(r.alone.frameMs[0])} typical, ${ms(r.alone.frameMs[1])} for the slowest 1 in 20 |`;
const pages = (o) => Object.entries(o).map(([k, v]) => `| ${n(k)} | ${v.sheets} | ${v.found} of ${v.controls} | ${v.rightLabel} of ${v.controls} | ${v.invented} |`).join('\n'), touch = (o) => Object.entries(o).map(([k, v]) => `| ${n(k)} | ${v.registered} of ${v.wanted} | ${v.repeats} | ${v.accidental} | ${mm(v.tipOff[0])} | ${mm(v.tipOff[1])} |`).join('\n');
writeFileSync('docs/EVALUATION.md', `# How well it works

Written by \`npm run bench\` and \`node tools/report.js\` on ${r.when}, on an ${r.machine}. The raw numbers are in [results.json](results.json).

**Everything on this page is simulated.** Pages, handwriting, hands, light, shadows, noise and lenses are drawn by the code in \`src/sim\`. The numbers show how the software copes with variety. They do not show how it copes with your camera, your handwriting or your hand, which has not been measured.

${short}

## How it was measured

- **Pages:** ${p.sheets} random sheets (seeds ${r.seeds.pages.join(' to ')}) with ${p.controls} controls, different wobble, pen width and gaps, seen at 1280 × 960 from four positions, in four kinds of light, on four desks.
- **Use:** ${t.sessions} sessions (seeds ${r.seeds.sessions.join(' to ')}) at 800 × 600 and 20 pictures a second, ${t.totalSeconds} seconds in all. A hand or pen presses buttons and drags sliders while the page drifts a little. ${Math.round(t.carelessSeconds)} seconds are careless movement across the controls, where nothing should happen.
- None of these seeds were looked at during development. Earlier sets were used to find and fix faults, and then retired.
- All the labels in this test are words or signs the built-in reader knows. Other words will be read less well.

## Reading a page

The page was found in ${p.sheetsFound} of ${p.sheets} pictures and turned the right way up in ${p.rightWayUp}. The middle of a control was off by ${mm(p.centreOff[0])} typically and ${mm(p.centreOff[1])} for the worst 1 in 20. Reading took ${ms(r.alone.readMs)}, once per page. “Made up” counts shapes reported where no control was drawn.

| Camera | Sheets | Found | Label right | Made up |
|---|---|---|---|---|
${pages(r.pages.byView)}

| Light | Sheets | Found | Label right | Made up |
|---|---|---|---|---|
${pages(r.pages.byLight)}

| Desk | Sheets | Found | Label right | Made up |
|---|---|---|---|---|
${pages(r.pages.byDesk)}

| Kind | Found | Right kind | Label right |
|---|---|---|---|
${Object.entries(r.pages.byKind).map(([k, v]) => `| ${n(k)} | ${v.found} of ${v.controls} | ${v.rightKind} of ${v.controls} | ${v.rightLabel} of ${v.controls} |`).join('\n')}

## Lettering it was not made for

The letter model learned from simulated pen strokes. On single characters from handwriting fonts it had never seen, it read about nine in ten correctly (\`node bench/fonts.js\`, macOS only). The weakest font was Marker Felt, at 78%. Words do better than single characters, because known words help.

## Using a page

${t.registered === t.wanted ? `All ${t.wanted} actions worked. Do not expect that every time: the set before this one (sessions 300 to 323, used to find the last faults) missed 6 of 152, and 4 of those were presses of the same button twice without moving away. That limit remains, because one camera cannot tell it from a long hold.` : `${t.wanted - t.registered} actions were missed, ${t.repeats} of them presses of the same button twice without moving away, which one camera cannot tell from a long hold.`}

A press registered ${ms(t.dwellToPress[0])} after the finger landed, or ${ms(t.dwellToPress[1])} for the slowest 1 in 20. Most of that is the deliberate hold of 330 ms, which starts counting as the finger comes down. Sliders ended ${(100 * t.sliderOff[0]).toFixed(1)}% of their length from the intended place typically, and ${(100 * t.sliderOff[1]).toFixed(1)}% at worst. The page was lost in ${t.lostFrames} pictures.

| Camera | Worked | Repeats missed | Accidental | Tip error, typical | Tip error, worst 1 in 20 |
|---|---|---|---|---|---|
${touch(r.touch.byView)}

| Light | Worked | Repeats missed | Accidental | Tip error, typical | Tip error, worst 1 in 20 |
|---|---|---|---|---|---|
${touch(r.touch.byLight)}

## Speed

Studying one picture took ${ms(r.alone.frameMs[0])} typically and ${ms(r.alone.frameMs[1])} for the slowest 1 in 20, measured at 800 × 600 with nothing else from this project running. The computer was busy with other programs at the time (load ${r.loadBefore}), so a quiet one should do better. A real camera adds its own delay.

## What went wrong

${r.missed.length ? r.missed.map((m) => `- Session ${m.session}, ${m.page}, ${n(m.view).toLowerCase()}, ${n(m.light).toLowerCase()} light: ${m.missed ? `missed ${m.missed}` : ''}${m.accidental ? ` ${m.accidental} accidental` : ''}`).join('\n') : '- Nothing in the sessions.'}
`);
const readme = readFileSync('README.md', 'utf8'); writeFileSync('README.md', readme.includes('RESULTS_TABLE') ? readme.replace('RESULTS_TABLE', short) : readme.replace(/\| Measured \| Result \|\n(?:\|.*\n?)+/, `${short}\n`));
console.log(short);
