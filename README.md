# AETHER — Spatial Interaction System 1.3

**Open it in your browser: https://poziljonovotabek2-cmd.github.io/aether-spatial/**

A local, browser-based procedural 3D workstation. Vite uses npm packages and local assets.

| File | Contents |
| --- | --- |
| `index.html` | HUD markup, CDN import map for use without Vite |
| `src/main.js` | Stage, render loop, input, camera, HUD |
| `src/models.js`, `src/kit.js` | The six procedural models; shared materials and geometry builders |
| `src/importer.js`, `src/geometry.js` | Reading CAD and mesh files; volume, area and closed-solid checks |
| `src/workbench.js`, `src/units.js`, `src/store.js` | Project panel, measuring, section cut; units, materials, report; saved files |
| `src/gestures.js` | Pure hand-pose classifier |
| `src/prefs.js` | Settings definitions, validation and storage |
| `src/audio.js`, `src/icons.js`, `src/util.js`, `src/styles.css` | Sound, icons, helpers, styles |

 No application server, API keys or externally downloaded 3D models are required.

## Local setup

Use a recent Chromium browser and Node.js 22 LTS with npm. From this directory:

```sh
npm install
npm run dev
```

Open the localhost URL Vite prints. Do not double-click the HTML file. Click **Initialize system** to request webcam access, or **Enter mouse control mode** to start without a camera. The workstation preview also accepts direct mouse input. Audio needs a user action. For the best experience, enable hardware acceleration and WebGL 2.

### Assets and deployment

`npm install` runs `setup-assets.js`: it copies the installed MediaPipe WASM runtime and two Fontsource files into `public/assets` and fetches the official Google hand landmarker float16 model (version 1), skipping the download if it is already there (`npm run assets -- --force` refreshes it). Internet access is required for setup. If installation scripts were disabled, the model download failed, or the asset directory was removed, run `npm run assets` before building. If the model is unavailable, mouse control still works. The standalone browser preview, outside Vite, uses a CDN import map and web assets instead. Vite replaces those paths with local resources.

```sh
npm test
npm run build
npm run preview
```

`npm test` checks syntax, gesture fixtures, settings validation and the geometry of every model in Node. `npm run test:browser` drives the built app in headless Chromium (build first; requires Playwright, see `tests/browser.test.mjs`). Neither replaces a try with a physical camera. Deploy the contents of `dist` using HTTPS, at the site root or in a sub-folder. The camera requires localhost or a secure HTTPS origin; embedded pages also need camera permission from the embedding page. Serve WASM with `application/wasm`. Use HTTPS when testing on a phone over a LAN, even if a plain HTTP address works for mouse interaction.

## Operation

The library selects Turbine Engine, Quantum Core, Orbital System, DNA Helix, Neural Sphere or Cyber Heart. Explore shows lit surfaces, Analysis adds outlines and picking, Hologram shows a swept translucent projection, and Particles uses mesh-sampled points. Wireframe is in the dock. In Analysis, hover over the model to inspect it. Hover or click individual planets in the orbital system. Click **Components** under the library (or press **L**) to list the parts: select a name to isolate it, use the eye to hide or show it. The app reopens on the last object you viewed. Expand/collapse the side panels with their headings; on small displays, use the cube and hand buttons. The settings gear exposes graphics, hand tracking, interaction, audio and appearance preferences.

### Your own designs

Press **O**, use **Open CAD file**, or drop a file on the page.

| Format | Notes |
| --- | --- |
| STEP, IGES | Best choice: exact units, part names and separate parts. Read by OpenCascade in a background worker. |
| 3MF, GLB | Units included. glTF with separate files: drop them together. Draco compression is not supported. |
| STL, OBJ, PLY | No units in the file: check **File units**. Loose bodies in one mesh are separated automatically. |

SolidWorks, Inventor, Fusion, CATIA and similar native files must be exported as STEP first. Limits: 300 MB, 6 million triangles; beyond 300 parts the smallest are grouped.

- **Properties:** size, surface, volume and mass for the chosen material. Totals follow the visible parts, so isolate a part in **Components** to weigh it alone. Parts that are not closed solids are flagged because their volume is unreliable.
- **Measure (D):** distance between two points with X/Y/Z components, or a diameter from three points on an edge. Points snap to mesh corners. Distances refer to the assembled model even while exploded.
- **Section cut (X):** along the file's X, Y or Z axis, with the cut material filled in orange.
- **Notes (N):** click a spot on a part and write what you found. The numbered pin follows the part as the model turns or explodes; click a pin to open its note, and tick **Done** when it is settled. Notes are kept with the file in this browser, on this computer only.
- **Save report:** one CSV row per part, followed by the notes with their coordinates in the original file. **S** saves the view including measurements and pins.

Curved surfaces are measured on their triangle mesh, so volumes and diameters of round shapes are slightly approximate. Use this for exploring and checking, not for final inspection or certification.

Files up to 150 MB are kept in this browser (IndexedDB) until you remove them from the list. Nothing is uploaded.

### Gestures

Use diffuse light, keep wrists and all fingers in frame and separate your hands. For single-hand gestures, keep the other hand out of view. The default view is mirrored. Let go of a pose before repeating it: change to another pose briefly, or take the hand out of view for about a second.

| Pose | Action |
| --- | --- |
| Open palm | Move horizontally or vertically to rotate; pause to stop imparting inertia. |
| Pinch | Touch index and thumb, then move the pinch to translate. Separate fingers to release. |
| Two open palms | Move hands apart to zoom in or together to zoom out. Range: 0.45–3×. |
| Two fists | Start close together, then spread to separate components. Bring them together to assemble. Re-enter the pose to establish a new reference distance. |
| Peace sign | Hold extended index and middle fingers for 0.5 seconds to toggle wireframe. |
| One fist | Hold to lock; release to unlock. |
| Index only | Aim at a component to inspect its name and vertex count. |
| Thumbs up | Hold for 0.8 seconds to restore the default assembled view. |

Adjust smoothing, sensitivity, pinch threshold and hold duration from Settings. Enable Debug mode to see landmark indices and normalized pinch distance. Preview visibility hides the sensor feed without stopping inference. Hand overlay controls the large skeleton; cursor feedback remains available. Disabling Camera releases the video tracks.

### Mouse, touch and keyboard

- Drag with the left button or one finger to rotate. Right-drag or move two fingers to pan. Wheel or pinch with two fingers to zoom. Double-click to reset.
- **Arrow keys** rotate, **Shift + arrows** move, **+ / −** zoom.
- **1–6** select the object in library order.
- **R** reset; **E** explode/assemble; **W** wireframe; **H** hologram; **P** particles; **A** auto rotation.
- **L** component list; **S** save the 3D view as a PNG; **?** help. Shortcuts also work on non-Latin keyboard layouts.
- **C** camera; **M** mute; **F** fullscreen; **Space** HUD/presentation; **Escape** dismiss panels or leave presentation.

## Privacy

No microphone is requested. Video frames and landmarks are processed in browser memory, not recorded, uploaded or included in preferences. The app uses localStorage for settings, including selected camera ID and last object. The camera never starts on its own; you turn it on each visit. A camera permission prompt is not an instruction to upload video. Use **C** to stop capture. Close the page to end the session.

## Troubleshooting

- **Permission denied:** allow camera access in browser site settings and OS privacy controls, close other camera applications, then retry. Select Default camera if a previously selected camera is disconnected. Use mouse mode while troubleshooting.
- **Missing model, WASM or fonts:** run `npm run assets`, check `public/assets/hand.task` and `public/assets/wasm/`, then rebuild. Check network restrictions on npm and storage.googleapis.com. Do not mix WASM from different package versions.
- **No hand detection:** ensure the sensor shows a live image, improve lighting, avoid cropped hands or a busy background, and check mirror orientation. Use a desktop browser with current WebAssembly support. GPU delegate startup falls back to CPU if unsupported.
- **Low frame rate:** lower quality, bloom and particle density. Disable atmospheric effects or the camera. Rendering automatically reduces resolution after sustained slow frames and restores it when there is headroom. Inference is scheduled separately but `detectForVideo` is synchronous on the browser thread.
- **Reduced graphics:** WebGL 2 is unavailable. Canvas 2D projects point samples and edges instead of full materials, bloom and GLSL. Enable hardware acceleration and restart the browser for full graphics. Reload after a graphics context loss.
- **No audio/fullscreen:** click a control first, check mute and master volume, and ensure the host permits fullscreen. Browser policy can block these features.

The STEP/IGES reader is [occt-import-js](https://github.com/kovacsv/occt-import-js) (LGPL-2.1), shipped unmodified as separate files with its licences in `assets/occt`.

See `TASKS.md` for remaining verification work.