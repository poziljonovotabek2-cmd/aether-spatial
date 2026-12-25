// The Project panel: opened files, properties, measuring and section cuts.
import * as T from 'three';
import { $, V, clamp } from './util.js';
import { pref, save } from './prefs.js';
import { icon } from './icons.js';
import { ACCEPT, ImportError, axes, modelBox, readModel } from './importer.js';
import { circleThrough } from './geometry.js';
import { listModels, putModel, putNotes, removeModel } from './store.js';
import { area, densityOf, grams, length, mass, materials, number, report, units, volume } from './units.js';

const KEEP_LIMIT = 150e6;
const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
/** `app` is the narrow view of the main module this panel is allowed to use. */
export function createWorkbench(app) {
  const entries = [];
  let current = null,
    loading = null;

  // ---- opening files
  const say = (text = '', bad = false) => {
    $('#importStatus').textContent = text;
    $('#importStatus').classList.toggle('bad', bad);
    $('#cancelImport').hidden = !loading;
    $('#openFile').disabled = !!loading;
  };
  async function load(entry, others = []) {
    if (loading) return app.notify('Another file is still opening');
    const job = (loading = new AbortController());
    app.showPanel();
    try {
      if (!entry.data) {
        entry.data = await readModel(entry.file, others, { signal: job.signal, status: say });
        entry.unit ||= entry.data.unit;
        entry.up ||= entry.data.up;
      }
      await app.idle();
      job.signal.throwIfAborted();
      loading = null;
      entry.notes ||= [];
      if (!entries.includes(entry)) {
        entries.push(entry);
        remember(entry, others);
      }
      current = entry;
      say();
      app.show(entry);
      return true;
    } catch (e) {
      loading = null;
      if (job.signal.aborted) say('Cancelled');
      else {
        if (!(e instanceof ImportError)) console.error(e);
        say(e instanceof ImportError ? e.message : 'This file could not be opened.', true);
      }
      return false;
    } finally {
      list();
    }
  }
  async function openFiles(files) {
    files = [...files];
    const primary = files.filter((f) =>
      ACCEPT.split(',').includes('.' + f.name.toLowerCase().split('.').pop()),
    );
    if (!files.length) return;
    // Side files (.bin, textures) travel with the model they were dropped with.
    const others = files.filter((f) => !primary.includes(f));
    for (const file of primary.length ? primary : [files[0]])
      if (!(await load({ file, title: file.name }, others))) break;
  }
  /** Writes run one after another, so a note typed straight after opening waits for the file's own record. */
  function queue(entry, write) {
    entry.saving = (entry.saving || Promise.resolve())
      .then(() => entry.removed || write())
      .catch((e) => {
        entry.unsaved = true;
        console.warn('This change will not be kept after a reload.', e);
        showNotes();
      });
  }
  function remember(entry, others) {
    if (entry.file.size > KEEP_LIMIT || others.length) {
      entry.unsaved = true;
      return;
    }
    queue(entry, async () => {
      const { key, file, title, unit, up } = entry;
      entry.key = await putModel({ ...(key && { key }), file, title, unit, up });
    });
  }
  const saveNotes = (entry) =>
    queue(
      entry,
      () =>
        entry.key &&
        putNotes(
          entry.key,
          entry.notes.map((n) => ({ ...n })),
        ),
    );
  const picker = $('#filePicker');
  picker.accept = ACCEPT;
  $('#openFile').onclick = () => picker.click();
  picker.onchange = () => {
    openFiles(picker.files);
    picker.value = '';
  };
  $('#cancelImport').onclick = () => loading?.abort(new Error('cancelled'));
  let depth = 0;
  const dragging = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const hint = (on) => ($('#drop').hidden = !on);
  addEventListener('dragenter', (e) => dragging(e) && (e.preventDefault(), hint(++depth > 0)));
  addEventListener('dragover', (e) => dragging(e) && e.preventDefault());
  addEventListener('dragleave', (e) => dragging(e) && hint((depth = Math.max(0, depth - 1)) > 0));
  addEventListener('drop', (e) => {
    if (!dragging(e)) return;
    e.preventDefault();
    hint((depth = 0));
    if (app.ready()) openFiles(e.dataTransfer.files);
  });
  listModels()
    .then((saved) => {
      entries.unshift(...saved);
      list();
    })
    .catch((e) => console.warn('Saved models are unavailable.', e));

  function list() {
    $('#projectList').replaceChildren(
      ...entries.map((entry) => {
        const open = el('button', { onclick: () => entry !== active() && load(entry) }, entry.file.name),
          drop = el('button', { innerHTML: icon('close') });
        open.setAttribute('aria-pressed', String(entry === active()));
        open.classList.toggle('on', entry === active());
        drop.setAttribute('aria-label', 'Remove ' + entry.file.name);
        drop.onclick = () => {
          entries.splice(entries.indexOf(entry), 1);
          queue(entry, async () => {
            entry.removed = true;
            if (entry.key) await removeModel(entry.key);
          });
          if (entry === active()) app.leave();
          list();
        };
        return el('div', { className: 'part' }, open, drop);
      }),
    );
    refresh();
  }
  const active = () => (app.imported() ? current : null);

  // ---- properties
  const factor = () => units[active().unit];
  /** Parts in millimetres, whatever the file used. */
  const partsInMm = () => {
    const f = factor();
    return active().data.parts.map((p) => ({
      name: p.name,
      size: p.box
        .getSize(V())
        .toArray()
        .map((v) => v * f),
      area: p.area * f * f,
      volume: p.volume * f ** 3,
      closed: p.closed,
    }));
  };
  function selectFrom(id, options, value, change) {
    const select = $(id);
    if (!select.options.length)
      for (const o of options) select.add(Array.isArray(o) ? new Option(o[1], o[0]) : new Option(o, o));
    select.value = value;
    select.onchange = () => change(select.value);
  }
  function refresh() {
    const entry = active();
    $('#projectTools').hidden = !entry;
    if (!entry) return;
    const change = (key) => (value) => {
      entry[key] = value;
      if (!entry.unsaved) remember(entry, []);
      if (key === 'up') app.show(entry);
      refresh();
    };
    selectFrom('#fileUnit', Object.keys(units), entry.unit, change('unit'));
    selectFrom(
      '#fileUp',
      [
        ['y', 'Y axis'],
        ['z', 'Z axis'],
      ],
      entry.up,
      change('up'),
    );
    const prefer = (key) => (value) => {
      pref[key] = value;
      save();
      refresh();
    };
    selectFrom('#showUnit', Object.keys(units), pref.unit, prefer('unit'));
    selectFrom('#material', Object.keys(materials), pref.material, prefer('material'));
    const custom = $('#customDensity');
    custom.parentNode.hidden = pref.material !== 'Custom';
    if (document.activeElement !== custom) custom.value = pref.customDensity;
    custom.onchange = () => {
      const v = parseFloat(custom.value);
      prefer('customDensity')(Number.isFinite(v) ? clamp(v, 0.01, 25) : pref.customDensity);
      custom.value = pref.customDensity;
    };
    const parts = partsInMm(),
      shown = parts.filter((_, i) => app.components()[i]?.node.visible),
      sum = (key) => shown.reduce((n, p) => n + p[key], 0),
      box = modelBox(entry.data.parts.filter((_, i) => app.components()[i]?.node.visible)),
      size = box.isEmpty() ? V() : box.getSize(V()).multiplyScalar(factor()),
      row = (label, value) => el('div', { className: 'row' }, label, el('span', { textContent: value }));
    $('#facts').replaceChildren(
      ...['x', 'y', 'z'].map((k) => row('Size ' + k.toUpperCase(), length(size[k], pref.unit))),
      row('Surface', area(sum('area'), pref.unit)),
      row('Volume', volume(sum('volume'), pref.unit)),
      row('Mass', mass(grams(sum('volume'), densityOf(pref)))),
      row('Triangles', entry.data.triangles.toLocaleString('en-US')),
    );
    const open = shown.filter((p) => p.closed === false).length,
      unchecked = shown.filter((p) => p.closed === null).length,
      notes = [];
    if (shown.length < parts.length)
      notes.push(`Totals cover the ${shown.length} of ${parts.length} visible parts.`);
    if (open)
      notes.push(
        `${open} ${open === 1 ? 'part is' : 'parts are'} not a closed solid, so volume and mass are only rough.`,
      );
    if (unchecked)
      notes.push(`${unchecked} large ${unchecked === 1 ? 'part was' : 'parts were'} not checked for gaps.`);
    $('#factNote').textContent = notes.join(' ');
    showMeasures();
    showSection();
  }
  /** Notes with positions in the coordinates of the original file. */
  const reportNotes = () => {
    const centre = modelBox(current.data.parts).getCenter(V()).toArray();
    return current.notes.map((n) => ({ ...n, at: n.at.map((v, i) => (v + centre[i]) * factor()) }));
  };
  $('#saveReport').onclick = () => {
    const entry = active(),
      csv = report(entry.data.title, partsInMm(), pref.unit, pref.material, densityOf(pref), reportNotes());
    // The byte order mark lets Excel read accented part names.
    app.download(
      new Blob(['\ufeff' + csv], { type: 'text/csv' }),
      entry.data.title.replace(/[^\p{L}\p{N}-]+/gu, '-') + '-report.csv',
    );
    app.notify('Report saved');
  };

  // ---- measuring
  const tools = { distance: 2, diameter: 3, note: 1 };
  let tool = null,
    points = [],
    hover = null,
    measures = [];
  const ray = new T.Raycaster(),
    pointer = new T.Vector2();
  /** Screen position to a point on a part, snapping to a nearby corner. */
  function pick(x, y) {
    pointer.set((2 * x) / innerWidth - 1, 1 - (2 * y) / innerHeight);
    ray.layers.enableAll();
    ray.setFromCamera(pointer, app.camera);
    const solids = app.solids().filter((m) => m.userData.component.node.visible),
      hit = ray
        .intersectObjects(solids, false)
        .find((h) => !section.axis || plane.distanceToPoint(h.point) >= 0);
    if (!hit) return null;
    const pos = hit.object.geometry.attributes.position;
    let world = hit.point,
      snapped = false,
      best = 11;
    for (const i of [hit.face.a, hit.face.b, hit.face.c]) {
      const corner = V().fromBufferAttribute(pos, i).applyMatrix4(hit.object.matrixWorld),
        s = project(corner),
        d = Math.hypot(s.x - x, s.y - y);
      if (d < best && (!section.axis || plane.distanceToPoint(corner) >= 0))
        [best, world, snapped] = [d, corner, true];
    }
    const component = hit.object.userData.component;
    return { component, local: component.node.worldToLocal(world.clone()), snapped };
  }
  const project = (world, w = innerWidth, h = innerHeight) => {
    const p = world.clone().project(app.camera);
    return { x: ((p.x + 1) * w) / 2, y: ((1 - p.y) * h) / 2 };
  };
  const worldOf = (p) => p.component.node.localToWorld(p.local.clone());
  // Distances always refer to the assembled model, even while it is exploded.
  const inFile = (p) => {
    const v = p.local.clone().add(p.component.home).divideScalar(current.scale);
    return V(...axes(current.up).map((a) => a.dot(v)));
  };
  function complete() {
    if (tool === 'note') {
      const [p] = points,
        note = {
          text: '',
          done: false,
          part: app.components().indexOf(p.component),
          name: p.component.name,
          at: inFile(p).toArray(),
        };
      current.notes.push(note);
      setTool('note');
      saveNotes(current);
      app.showPanel();
      select(note, true);
      return;
    }
    const [a, b, c] = points.map(inFile);
    if (tool === 'distance') {
      const d = b.clone().sub(a);
      if (d.length() * current.scale > 1e-5)
        measures.push({ kind: tool, points, value: d.length(), delta: d.toArray().map(Math.abs) });
      else app.notify('Both points are the same. Pick two different points.');
    } else {
      const circle = circleThrough(a, b, c);
      if (circle) measures.push({ kind: tool, points, value: circle.diameter });
      else app.notify('Those points are in one line. Pick three around the edge.');
    }
    points = [];
    showMeasures();
  }
  function setTool(next) {
    if (!active()) return app.notify('Open a file first · O');
    tool = tool === next ? null : next;
    points = [];
    hover = null;
    app.canvas.style.cursor = tool ? 'crosshair' : '';
    app.clearHover();
    showMeasures();
  }
  // ---- notes
  let selected = null;
  /** Where a note sits now, following its part as the model turns or explodes. */
  function pin(note) {
    const component = app.components()[note.part];
    if (!component?.node.visible) return null;
    const local = V();
    axes(current.up).forEach((axis, i) => local.addScaledVector(axis, note.at[i] * current.scale));
    return component.node.localToWorld(local.sub(component.home));
  }
  function select(note, edit = false) {
    selected = note;
    // A note on a hidden part would otherwise have no pin to look at.
    const component = app.components()[note?.part];
    if (component && !component.node.visible) app.reveal(component);
    showNotes();
    const row = $('#noteRows .on');
    row?.scrollIntoView({ block: 'nearest' });
    if (edit) row?.querySelector('textarea').focus({ preventScroll: true });
  }
  function showNotes() {
    const entry = active();
    if (!entry) return;
    $('#noteHint').textContent =
      tool === 'note'
        ? 'Click the spot on the model that the note is about.'
        : entry.unsaved && entry.notes.length
          ? 'These notes cannot be kept in this browser. Save a report before closing the page.'
          : '';
    const typing = document.activeElement?.closest?.('#noteRows') && document.activeElement.dataset.note;
    $('#noteRows').replaceChildren(
      ...entry.notes.map((note, i) => {
        const number = el('button', { className: 'pin', textContent: i + 1, onclick: () => select(note) }),
          words = el('textarea', { value: note.text, rows: 2, maxLength: 2000, placeholder: 'Write a note' }),
          done = el('input', { type: 'checkbox', checked: note.done }),
          remove = el('button', { innerHTML: icon('close') }),
          row = el(
            'div',
            { className: 'note' },
            number,
            el('div', {}, el('small', { textContent: note.name }), words, el('label', {}, 'Done', done)),
            remove,
          );
        row.classList.toggle('on', note === selected);
        row.classList.toggle('done', note.done);
        number.setAttribute('aria-label', `Show note ${i + 1} on the model`);
        words.setAttribute('aria-label', `Note ${i + 1} on ${note.name}`);
        words.dataset.note = i;
        words.onfocus = () => {
          selected = note;
          for (const other of $('#noteRows').children) other.classList.toggle('on', other === row);
        };
        words.oninput = () => {
          note.text = words.value;
          saveNotes(entry);
        };
        done.onchange = () => {
          note.done = done.checked;
          row.classList.toggle('done', note.done);
          saveNotes(entry);
        };
        remove.setAttribute('aria-label', 'Delete note ' + (i + 1));
        remove.onclick = () => {
          entry.notes.splice(entry.notes.indexOf(note), 1);
          if (selected === note) selected = null;
          saveNotes(entry);
          showNotes();
        };
        return row;
      }),
    );
    if (typing) $(`#noteRows [data-note="${typing}"]`)?.focus({ preventScroll: true });
  }
  function drawNotes(c, w, h, colour) {
    current.notes.forEach((note, i) => {
      const world = pin(note);
      if (!world) return;
      const p = project(world, w, h),
        on = note === selected,
        y = p.y - 26;
      c.globalAlpha = note.done && !on ? 0.5 : 1;
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x, y + 11);
      c.stroke();
      c.beginPath();
      c.arc(p.x, p.y, 2.5, 0, 7);
      c.fill();
      c.beginPath();
      c.arc(p.x, y, 11, 0, 7);
      c.fillStyle = on ? colour : '#04121b';
      c.fill();
      c.stroke();
      c.fillStyle = on ? '#04121b' : colour;
      c.textAlign = 'center';
      c.fillText(note.done ? '✓' : i + 1, p.x, y + 4);
      c.textAlign = 'left';
      c.fillStyle = colour;
      const line = note.text.split('\n')[0].trim();
      if (!on || !line) return;
      const words = line.length > 42 ? line.slice(0, 41) + '…' : line,
        width = c.measureText(words).width + 14,
        // Flip to the other side of the pin near the edge.
        x = p.x + 16 + width > w ? p.x - 16 - width : p.x + 16;
      c.fillStyle = '#04121bee';
      c.fillRect(x, y - 11, width, 22);
      c.strokeRect(x, y - 11, width, 22);
      c.fillStyle = colour;
      c.fillText(words, x + 7, y + 4);
    });
    c.globalAlpha = 1;
  }
  const text = (m) => (m.kind === 'diameter' ? '⌀ ' : '') + length(m.value * factor(), pref.unit);
  function showMeasures() {
    if (!active()) return;
    for (const name of Object.keys(tools)) {
      const b = $('#' + name + 'Tool');
      b.classList.toggle('on', tool === name);
      b.setAttribute('aria-pressed', String(tool === name));
    }
    showNotes();
    const left = tool && tools[tool] - points.length;
    $('#measureHint').textContent =
      !tool || tool === 'note'
        ? ''
        : tool === 'distance'
          ? left === 2
            ? 'Click the first point on the model. It snaps to corners.'
            : 'Click the second point.'
          : `Click ${left} more ${left === 1 ? 'point' : 'points'} on the edge of the hole or shaft.`;
    $('#measureRows').replaceChildren(
      ...measures.map((m, i) => {
        const remove = el('button', { innerHTML: icon('close') }),
          detail = m.delta
            ? 'ΔX ' +
              m.delta
                .map((v) => number((v * factor()) / units[pref.unit]))
                .join('  ΔY ')
                .replace(/ΔY (\S+)$/, 'ΔZ $1')
            : 'Diameter';
        remove.setAttribute('aria-label', 'Remove measurement ' + (i + 1));
        remove.onclick = () => {
          measures.splice(i, 1);
          showMeasures();
        };
        return el(
          'div',
          { className: 'part' },
          el(
            'div',
            { className: 'reading' },
            el('b', { textContent: text(m) }),
            el('small', { textContent: detail }),
          ),
          remove,
        );
      }),
    );
  }
  for (const name of Object.keys(tools)) $('#' + name + 'Tool').onclick = () => setTool(name);

  /** Draw measurements; also used for saved images, where the canvas has another size. */
  function draw(c, w, h, colour) {
    if (!active() || !(measures.length || points.length || hover || current.notes.length)) return;
    c.save();
    c.font = '12px Plex,monospace';
    c.lineWidth = 1.5;
    c.strokeStyle = c.fillStyle = colour;
    c.globalAlpha = 1;
    const dot = (p, r) => {
      c.beginPath();
      c.arc(p.x, p.y, r, 0, 7);
      c.stroke();
    };
    for (const m of measures) {
      if (m.points.some((p) => !p.component.node.visible)) continue;
      const s = m.points.map((p) => project(worldOf(p), w, h));
      c.beginPath();
      s.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y));
      if (m.kind === 'diameter') c.closePath();
      c.stroke();
      s.forEach((p) => dot(p, 3.5));
      const x = s.reduce((n, p) => n + p.x, 0) / s.length,
        y = s.reduce((n, p) => n + p.y, 0) / s.length,
        label = text(m),
        width = c.measureText(label).width + 14;
      c.save();
      c.fillStyle = '#04121bee';
      c.fillRect(x - width / 2, y - 11, width, 22);
      c.strokeRect(x - width / 2, y - 11, width, 22);
      c.restore();
      c.fillText(label, x - width / 2 + 7, y + 4);
    }
    drawNotes(c, w, h, colour);
    for (const p of points) dot(project(worldOf(p), w, h), 5);
    if (hover) dot(project(worldOf(hover), w, h), hover.snapped ? 7 : 3);
    c.restore();
  }

  // ---- section cut
  const section = { axis: '', at: 0.5, flip: false },
    plane = new T.Plane(),
    local = new T.Plane();
  const stencil = (side, op) =>
    new T.MeshBasicMaterial({
      side,
      colorWrite: false,
      depthWrite: false,
      depthFunc: T.AlwaysDepth,
      stencilWrite: true,
      stencilFunc: T.AlwaysStencilFunc,
      stencilFail: op,
      stencilZFail: op,
      stencilZPass: op,
      clippingPlanes: [plane],
    });
  const inside = stencil(T.BackSide, T.IncrementWrapStencilOp),
    outside = stencil(T.FrontSide, T.DecrementWrapStencilOp);
  // Counting back faces against front faces marks where the cut runs through solid material.
  const cap = new T.Mesh(
    new T.PlaneGeometry(14, 14),
    new T.MeshBasicMaterial({
      color: 0xffa63d,
      side: T.DoubleSide,
      stencilWrite: true,
      stencilRef: 0,
      stencilFunc: T.NotEqualStencilFunc,
      stencilFail: T.ReplaceStencilOp,
      stencilZFail: T.ReplaceStencilOp,
      stencilZPass: T.ReplaceStencilOp,
    }),
  );
  cap.renderOrder = 2;
  cap.visible = false;
  cap.onAfterRender = (renderer) => renderer.clearStencil();
  app.scene.add(cap);
  let helpers = [];
  function setSection(axis) {
    if (axis && !app.canClip) return app.notify('Section cuts need WebGL 2');
    if (axis && !active()) return;
    if (axis && axis !== section.axis) {
      // Remove the half nearer the viewer, so the cut face is in sight.
      const n = axes(current.up)['xyz'.indexOf(axis)].clone().transformDirection(app.root.matrixWorld);
      section.flip = n.dot(app.camera.position) < 0;
    }
    section.axis = axis;
    app.clip(axis ? [plane] : null);
    if (axis && !helpers.length)
      for (const m of app.solids()) {
        if (m.userData.component.part?.closed === false) continue;
        for (const material of [inside, outside]) {
          const helper = new T.Mesh(m.geometry, material);
          helper.renderOrder = 1;
          m.add(helper);
          helpers.push(helper);
        }
      }
    showSection();
  }
  function showSection() {
    if (!active()) return;
    const box = modelBox(active().data.parts),
      f = factor();
    for (const b of document.querySelectorAll('#sectionAxes button')) {
      const on = b.dataset.axis === section.axis;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
    $('#sectionMore').hidden = !section.axis;
    if (!section.axis) return;
    const k = section.axis,
      depth = (box.max[k] - box.min[k]) * section.at * f;
    $('#sectionAt').value = section.at;
    $('#sectionValue').textContent = `${k.toUpperCase()} + ${length(depth, pref.unit)}`;
    $('#sectionAt').setAttribute('aria-valuetext', length(depth, pref.unit));
  }
  for (const b of document.querySelectorAll('#sectionAxes button'))
    b.onclick = () => setSection(b.dataset.axis);
  $('#sectionAt').oninput = (e) => {
    section.at = +e.target.value;
    showSection();
  };
  $('#sectionFlip').onclick = () => {
    section.flip = !section.flip;
  };
  /** Keep the cut attached to the model as it turns; called before every render. */
  function update(showCap) {
    if (!section.axis || !active()) {
      cap.visible = false;
      for (const m of helpers) m.visible = false;
      return;
    }
    const n = axes(current.up)['xyz'.indexOf(section.axis)],
      box = modelBox(current.data.parts),
      half = ((box.max[section.axis] - box.min[section.axis]) / 2) * current.scale,
      // Stay a hair inside the end faces, where the cut would flicker.
      at = clamp((section.at * 2 - 1) * half, -half * 0.999, half * 0.999);
    if (section.flip) local.set(n, -at);
    else local.set(n.clone().negate(), at);
    app.root.updateMatrixWorld(true);
    plane.copy(local).applyMatrix4(app.root.matrixWorld);
    cap.visible = showCap;
    for (const m of helpers) m.visible = showCap;
    plane.projectPoint(app.root.position, cap.position);
    cap.lookAt(
      cap.position.x - plane.normal.x,
      cap.position.y - plane.normal.y,
      cap.position.z - plane.normal.z,
    );
    cap.updateMatrixWorld();
  }

  return {
    openFiles,
    list,
    refresh,
    draw,
    update,
    toggleMeasure: () => setTool('distance'),
    toggleSection: () => setSection(section.axis ? '' : 'x'),
    measuring: () => !!tool && !!active(),
    toggleNote: () => setTool('note'),
    /** Open the note whose pin is under the pointer. */
    openPin(x, y) {
      if (!active()) return false;
      const near = [...current.notes].reverse().find((note) => {
        const world = pin(note);
        if (!world) return false;
        const p = project(world);
        return Math.hypot(p.x - x, p.y - 26 - y) < 14;
      });
      if (!near) return false;
      app.showPanel();
      select(near);
      return true;
    },
    move(x, y) {
      hover = pick(x, y);
    },
    click(x, y) {
      const p = pick(x, y);
      if (!p) return;
      points.push(p);
      if (points.length === tools[tool]) complete();
      else showMeasures();
      app.tone();
    },
    escape() {
      if (!tool) return false;
      setTool(tool);
      return true;
    },
    /** Forget everything tied to the previous model. */
    clear() {
      helpers = [];
      measures = [];
      points = [];
      tool = hover = selected = null;
      section.axis = '';
      section.at = 0.5;
      section.flip = false;
      app.canvas.style.cursor = '';
      app.clip(null);
    },
  };
}
