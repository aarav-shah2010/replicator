# What this builds on

Notes from public searches in December 2026. Papers were found through searches and summaries; most were not read in full. Star counts are from GitHub at the time.

## Tangible and paper interfaces

- **DigitalDesk** (Wellner, 1991) put a camera and a projector above a desk and followed a bare finger. Its first prototype was a calculator, which is why Replicator has one. [Paper](https://rauterberg.employee.id.tue.nl/publications/wellner-91.pdf)
- **Tangible user interfaces** make physical things both the display and the control. [Overview](https://cacm.acm.org/research/the-tangible-user-interface-and-its-evolution)
- **Dynamicland** runs programs from paper marked with dots, using ceiling cameras and projectors. [Report](https://dynamicland.org/2022/Progress_report/) [Folk Computer](https://github.com/FolkComputer/folk) (329 stars) is a related open system.
- **reacTIVision** (336 stars) follows printed markers on a table.

**What Replicator takes:** the paper itself should be the interface. **What it changes:** no projector and no printed markers. Your drawing is the marker, and the answer appears on a copy of the page on screen.

## Closest projects found

[HandFlow](https://github.com/AndyHuynh24/HandFlow) operates a printed 24-button sheet with printed markers and a trained hand model. Several small projects turn paper into a piano. The searches found no project that makes arbitrary hand-drawn controls work live. That describes the searches; it does not prove none exists.

## From sketches to interfaces

- [Make Real](https://tldraw.dev/blog/make-real-the-story-so-far) by tldraw sends a drawing to a model and gets a web page back. [screenshot-to-code](https://github.com/abi/screenshot-to-code) is similar.
- [Sketch2Code](https://par.nsf.gov/servlets/purl/10591121) is a benchmark of 731 sketches of 484 pages.
- Studies disagree with simple outline-finding: [one](https://arxiv.org/pdf/2008.05132) reports low scores for it on screenshots of apps, and [another](https://arxiv.org/pdf/1905.13750) found deep learning ahead on paper wireframes.

**What Replicator takes:** drawing is a good way to say what you want. **What it changes:** it produces checked data, not code, and knows only four kinds of control. With so few kinds and a page seen straight on, outline-finding is enough.

## Telling touch from hovering

This is the hard part, and it shaped the design most.

- [UbiTouch](https://arxiv.org/pdf/2412.10565) says plain colour pictures fail to separate the two.
- [EgoTouch](https://arxiv.org/html/2509.01786v1) reports 96.4% with a trained model on a headset camera.
- [A CVPR 2026 paper](https://cvpr.thecvf.com/virtual/2026/poster/38953) reports 95.96% by learning depth.
- [HaloTouch](https://arxiv.org/html/2503.01197v1) and ShadowTouch add their own light.

Even 96% per decision, many times a second, means frequent false presses. So Replicator asks for a pause. Studies of selecting by gaze suggest that pauses somewhere between a quarter of a second and one second work, with more mistakes when they are short. Fingers are steadier than eyes, and the default here is 0.33 seconds.

## Following hands

[MediaPipe](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) finds 21 points on a hand in about 17 ms on a phone. It would be a good addition for hands over a cluttered page. It needs a model download, and it estimates a joint rather than the visible end of the finger. Comparing with the scan needs neither, and also follows a pen.

## Speech

Browsers have begun to offer speech recognition that stays on the device ([available](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/available_static), [install](https://developer.mozilla.org/docs/Web/API/SpeechRecognition/install_static)). Replicator uses only that kind.
