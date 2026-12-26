# How Replicator works

One camera picture goes through the same steps every time. Nothing here needs a graphics card, a download or a network connection.

| Step | Where | What it does |
|---|---|---|
| Find the page | `src/vision/sheet.js` | Tries several brightness splits, fits four sides, and accepts a side only if the inside is steadily brighter than the outside. A drawn line darkens both sides equally, so a drawn box cannot pass for the page. On pale desks it also adds up faint edges along whole lines. |
| Straighten it | `src/vision/geometry.js`, `scan.js` | Works out the page's proportions from its perspective, then removes the perspective. |
| Read it, once | `src/vision/scan.js` | Separates ink from uneven light, finds enclosed shapes and knobbed lines, and decides which way up the page is by which way the writing reads best. |
| Read the labels | `src/vision/letters.js` | A small letter model (72 hidden units) trained on simulated pen strokes, then a search for known words that copes with touching letters. |
| Follow it | `src/vision/track.js` | Uses your drawing as the marker. Every frame is matched to the first scan, not to the previous frame, so errors do not build up. |
| Find the fingertip | `src/vision/finger.js` | Compares the straightened page with the scan. A shadow darkens paper evenly; a hand or pen changes its colour or blocks nearly all the light. No skin colour is assumed. The tip is the end that is both far from the palm and thin for a long way, which rules out curled fingers. |
| Decide what was meant | `src/core/touch.js` | Hold still to press or take hold. See below. |
| Do it | `src/core/actions.js` | Runs one action from a fixed list, after checking it again. |

`src/core/surface.js` joins the steps. The same code runs in the browser (in a worker), in the tests and in the benchmark.

## The page as data

Reading a page produces a small document, not a program. This is all of it for one button:

```json
{ "id": "c2", "kind": "button", "shape": "round", "label": "▶", "sure": 0.98,
  "box": { "x": 121.5, "y": 33, "w": 53.5, "h": 54.5 },
  "enabled": true, "binding": { "action": "media.toggle" } }
```

Positions are in millimetres on the paper. `checkSpec` in `src/core/spec.js` rejects the whole page if anything is unknown, missing or out of range. Drawings, spoken words and the language model can only ever produce this. You can see it in the app under “See the page as data”.

## Deciding what a control does

1. The label and the rest of the page usually settle it: a page with ▶ and VOLUME is a music player.
2. Your own words change it: “make the dial change the speed, up to 150 percent”.
3. If you ask, a language model already running on this computer suggests actions. It must answer in a fixed form that lists the allowed actions for each control. Suggestions that do not fit are dropped.

## Why you hold still instead of tapping

One ordinary camera cannot reliably tell a finger that touches paper from one a few millimetres above it. Research that does this well adds depth sensors, special light or large trained models ([RESEARCH.md](RESEARCH.md)). Replicator is honest about that and asks for a short pause instead:

- Holding still for about a third of a second presses a button. A slider or dial takes hold a little sooner, then follows you.
- At least four separate sightings are needed, so one bad frame cannot press anything.
- Nothing happens while the page is moving, lost, or more than about half covered.
- Lifting a finger drags its image sideways, and a hand may pass along the slider on its way out. So a slider goes back to where the finger last rested.
- To press the same button twice, move off it and come back.

## Camera positions

| Position | Good for | Watch out for |
|---|---|---|
| Phone or webcam above the page | The best results | Needs something to stand it on |
| Phone at an angle | Nearly as good | The far edge is smaller |
| Laptop with the lid tipped down | No extra equipment | The page is upside down to the camera, which is handled. The lid must tip far enough to see all four corners |
| Page propped up facing the laptop | Quick to try | Your hand comes in from the side and covers more |

A fingertip is seen slightly above the point it touches. Replicator works out where the camera is from the shape of the page and corrects for it. “Line up my finger” measures what is left.

An iPhone can act as a camera through Continuity Camera, and then appears in the camera list. Replicator does not open itself to other devices on your network.

## Choices that were made and why

- **No vision library.** Page finding, tracking and finger finding are about 600 lines of plain JavaScript. That keeps installation to one command and every step inspectable.
- **Difference from the scan, not a hand model.** The page is known, so anything that is not the page stands out. It also works with a pen, a glove or any skin colour. The price is that the scan must be taken with hands off the page.
- **Data, not generated code.** Tools that turn sketches into code are more flexible. Here the result moves real things, so a short fixed list of actions is worth more than flexibility.
- **A practice camera.** It draws the page, hand, shadow, noise and lens, and feeds the same code. It makes every test repeatable, and lets anyone try Replicator without a camera.
