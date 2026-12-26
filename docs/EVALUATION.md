# How well it works

Written by `npm run bench` and `node tools/report.js` on 2026-12-25, on an Apple M5. The raw numbers are in [results.json](results.json).

**Everything on this page is simulated.** Pages, handwriting, hands, light, shadows, noise and lenses are drawn by the code in `src/sim`. The numbers show how the software copes with variety. They do not show how it copes with your camera, your handwriting or your hand, which has not been measured.

| Measured | Result |
|---|---|
| Drawn controls found | 776 of 777 (99.9%) |
| Right kind of control | 776 of 777 (99.9%) |
| Label read exactly | 761 of 777 (97.9%) |
| Fingertip error | 1.3 mm typical, 2.5 mm for the worst 1 in 20 |
| Intended actions that worked | 152 of 152 (100.0%) |
| Accidental actions | 0 in 4.5 minutes of use |
| Time to study one picture | 41 ms typical, 63 ms for the slowest 1 in 20 |

## How it was measured

- **Pages:** 160 random sheets (seeds 5000 to 5159) with 777 controls, different wobble, pen width and gaps, seen at 1280 × 960 from four positions, in four kinds of light, on four desks.
- **Use:** 24 sessions (seeds 500 to 523) at 800 × 600 and 20 pictures a second, 267 seconds in all. A hand or pen presses buttons and drags sliders while the page drifts a little. 46 seconds are careless movement across the controls, where nothing should happen.
- None of these seeds were looked at during development. Earlier sets were used to find and fix faults, and then retired.
- All the labels in this test are words or signs the built-in reader knows. Other words will be read less well.

## Reading a page

The page was found in 160 of 160 pictures and turned the right way up in 160. The middle of a control was off by 0.4 mm typically and 0.9 mm for the worst 1 in 20. Reading took 725 ms, once per page. “Made up” counts shapes reported where no control was drawn.

| Camera | Sheets | Found | Label right | Made up |
|---|---|---|---|---|
| Laptop, lid tipped | 40 | 192 of 192 | 191 of 192 | 0 |
| Above the page | 40 | 205 of 205 | 201 of 205 | 1 |
| Phone at an angle | 40 | 187 of 188 | 183 of 188 | 4 |
| Page facing the camera | 40 | 192 of 192 | 186 of 192 | 4 |

| Light | Sheets | Found | Label right | Made up |
|---|---|---|---|---|
| Dim | 40 | 194 of 194 | 193 of 194 | 1 |
| Even | 40 | 195 of 195 | 188 of 195 | 3 |
| From one side | 40 | 199 of 200 | 195 of 200 | 4 |
| Warm lamp | 40 | 188 of 188 | 185 of 188 | 1 |

| Desk | Sheets | Found | Label right | Made up |
|---|---|---|---|---|
| Dark | 48 | 240 of 240 | 234 of 240 | 3 |
| Grey | 40 | 197 of 197 | 191 of 197 | 3 |
| Pale | 32 | 158 of 158 | 158 of 158 | 0 |
| Wood | 40 | 181 of 182 | 178 of 182 | 3 |

| Kind | Found | Right kind | Label right |
|---|---|---|---|
| Buttons | 324 of 325 | 324 of 325 | 321 of 325 |
| Sliders | 240 of 240 | 240 of 240 | 237 of 240 |
| Dials | 111 of 111 | 111 of 111 | 105 of 111 |
| Switches | 101 of 101 | 101 of 101 | 98 of 101 |

## Lettering it was not made for

The letter model learned from simulated pen strokes. On single characters from handwriting fonts it had never seen, it read about nine in ten correctly (`node bench/fonts.js`, macOS only). The weakest font was Marker Felt, at 78%. Words do better than single characters, because known words help.

## Using a page

All 152 actions worked. Do not expect that every time: the set before this one (sessions 300 to 323, used to find the last faults) missed 6 of 152, and 4 of those were presses of the same button twice without moving away. That limit remains, because one camera cannot tell it from a long hold.

A press registered 319 ms after the finger landed, or 395 ms for the slowest 1 in 20. Most of that is the deliberate hold of 330 ms, which starts counting as the finger comes down. Sliders ended 0.7% of their length from the intended place typically, and 1.3% at worst. The page was lost in 0 pictures.

| Camera | Worked | Repeats missed | Accidental | Tip error, typical | Tip error, worst 1 in 20 |
|---|---|---|---|---|---|
| Laptop, lid tipped | 38 of 38 | 0 | 0 | 1.0 mm | 1.9 mm |
| Above the page | 38 of 38 | 0 | 0 | 1.2 mm | 2.2 mm |
| Phone at an angle | 38 of 38 | 0 | 0 | 1.6 mm | 3.0 mm |
| Page facing the camera | 38 of 38 | 0 | 0 | 1.4 mm | 2.2 mm |

| Light | Worked | Repeats missed | Accidental | Tip error, typical | Tip error, worst 1 in 20 |
|---|---|---|---|---|---|
| Dim | 38 of 38 | 0 | 0 | 1.2 mm | 2.1 mm |
| Even | 38 of 38 | 0 | 0 | 1.4 mm | 2.9 mm |
| From one side | 38 of 38 | 0 | 0 | 1.4 mm | 2.5 mm |
| Warm lamp | 38 of 38 | 0 | 0 | 1.5 mm | 2.3 mm |

## Speed

Studying one picture took 41 ms typically and 63 ms for the slowest 1 in 20, measured at 800 × 600 with nothing else from this project running. The computer was busy with other programs at the time (load 4.6), so a quiet one should do better. A real camera adds its own delay.

## What went wrong

- Nothing in the sessions.
