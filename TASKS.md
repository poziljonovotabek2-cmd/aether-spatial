# AETHER verification log

## Written, pending runtime verification

- [x] npm/Vite setup and asset provisioning script
- [x] Three.js scene, turbine, platform, camera and lighting
- [x] Startup, HUD, object selectors and telemetry
- [x] MediaPipe initialization, hand filtering and gesture classifier
- [x] Manipulation, inspection and component separation
- [x] Render modes, surface particles and bloom
- [x] Five additional procedural models
- [x] Sound, input fallbacks, preferences, responsive controls
- [x] Adaptive graphics, camera error handling, fallback projection and test fixtures

## Still to run

No shell, browser automation or physical webcam was available during implementation. File inspection is not a passing test result.

- [ ] Run npm install, inspect local assets, run npm test and npm run build. Launch both npm run dev and npm run preview. Check console and network logs.
- [ ] Cycle 1–6 and all render modes repeatedly, inspect memory use and check teardown. Check the turbine front face, labels, exploded layouts, switching under rapid input, FPS, and adaptive resolution on real hardware.
- [ ] Test mouse, wheel, touch gestures, shortcut keys, fullscreen, presentation mode, volume, settings persistence and defaults.
- [ ] Capture desktop, ultrawide, tablet and mobile screenshots. Check narrow/short displays, readability and panel overlap.
- [ ] Test model/WASM failure, blocked camera, busy/disconnected camera, hiding the preview, switching cameras and camera release. Confirm no video leaves the device.
- [ ] Verify all eight gestures, handedness crossing, hand loss, latency, debounce and hold timing on physical cameras. Tune thresholds as necessary.
- [ ] Profile synchronous vision inference and move it to a worker if frame pacing is inadequate. Check reduced graphics separately; it does not emulate GPU materials.
