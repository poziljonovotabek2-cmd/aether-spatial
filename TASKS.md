# AETHER verification log

## Verified automatically (`npm test`, `npm run test:browser`)

- [x] Build, local assets, clean console and network log
- [x] All six objects in every render mode, rapid switching, explode and reset
- [x] Mouse, keyboard, panels, focus, presentation mode, settings, damaged settings, image export
- [x] Camera start, missing saved camera, blocked camera, release (Chromium's simulated camera)
- [x] STEP, IGES, STL, 3MF, GLB, OBJ and PLY import with known dimensions, volume and mass; measuring, section cut, report, saved files, damaged files
- [x] Canvas 2D fallback without WebGL 2
- [x] Dock and header fit at 390x844, 844x390, 820x1180, 1366x768 and 2560x1080

## Needs real hardware

- [ ] All eight gestures, handedness crossing, hand loss, latency and hold timing with a physical camera. Tune thresholds as necessary.
- [ ] FPS, adaptive resolution and long-session memory on a real GPU. Automated runs use software rendering.
- [ ] Large production assemblies (hundreds of parts, millions of triangles)
- [ ] Touch gestures on a phone; Safari and Firefox.
- [ ] Profile synchronous vision inference and move it to a worker if frame pacing is inadequate.
