// User interface: screen, sound, keyboard, program library.
'use strict';

(function () {
  const $ = (id) => document.getElementById(id);
  const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

  // ------------------------------------------------------------ machine + screen
  const machine = new Pravetz8D(b64ToBytes(PRAVETZ_ROM_B64), b64ToBytes(DISK_PROM_B64));
  const charMap = machine.buildCharMap();
  const canvas = $('screen');
  const ctx2d = canvas.getContext('2d');
  const image = ctx2d.createImageData(SCREEN_W, SCREEN_H);
  const image32 = new Uint32Array(image.data.buffer);

  let running = false, paused = false, turbo = false, soundOn = true;
  let current = null;           // selected library item

  function draw() {
    image32.set(machine.pixels);
    ctx2d.putImageData(image, 0, 0);
  }

  // ------------------------------------------------------------ sound
  let audioCtx = null, ring = new Float32Array(32768), rHead = 0, rTail = 0, lastSample = 0;
  function ringFill() { return (rHead - rTail + ring.length) % ring.length; }
  function startAudio() {
    if (audioCtx) { audioCtx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    machine.setSampleRate(audioCtx.sampleRate);
    const node = audioCtx.createScriptProcessor(2048, 0, 1);
    node.onaudioprocess = (e) => {
      const out = e.outputBuffer.getChannelData(0);
      for (let i = 0; i < out.length; i++) {
        if (rTail !== rHead) { lastSample = ring[rTail]; rTail = (rTail + 1) % ring.length; }
        else lastSample *= 0.995;               // underrun: fade instead of clicking
        out[i] = lastSample;
      }
    };
    // DC-blocking filter: the AY outputs only positive levels
    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 20;
    const gain = audioCtx.createGain(); gain.gain.value = 0.5;
    node.connect(hp); hp.connect(gain); gain.connect(audioCtx.destination);
    const maxFill = Math.round(audioCtx.sampleRate * 0.15);   // keep latency ≤ 150 ms
    machine.audioOut = (s) => {
      if (!soundOn || turbo || audioCtx.state !== 'running') return;
      if (ringFill() > maxFill) return;          // emulation slightly ahead of the sound card: drop
      ring[rHead] = s; rHead = (rHead + 1) % ring.length;
    };
  }

  // ------------------------------------------------------------ keyboard
  // Physical keys (by KeyboardEvent.code) → Pravetz 8D matrix [row, col].
  const PHYS = {
    KeyA: [6, 5], KeyB: [2, 2], KeyC: [2, 7], KeyD: [1, 7], KeyE: [6, 3], KeyF: [1, 3], KeyG: [6, 2],
    KeyH: [6, 1], KeyI: [5, 1], KeyJ: [1, 0], KeyK: [3, 0], KeyL: [7, 1], KeyM: [2, 0], KeyN: [0, 1],
    KeyO: [5, 2], KeyP: [5, 3], KeyQ: [1, 6], KeyR: [1, 2], KeyS: [6, 6], KeyT: [1, 1], KeyU: [5, 0],
    KeyV: [0, 3], KeyW: [6, 7], KeyX: [0, 6], KeyY: [6, 0], KeyZ: [2, 5],
    Space: [4, 0], ArrowUp: [4, 3], ArrowLeft: [4, 5], ArrowDown: [4, 6], ArrowRight: [4, 7],
    ShiftLeft: [4, 4], ShiftRight: [7, 4], ControlLeft: [2, 4], ControlRight: [2, 4],
    AltLeft: [5, 4], AltRight: [5, 4],
    Enter: [7, 5], NumpadEnter: [7, 5], Backspace: [5, 5], Delete: [5, 5], Escape: [1, 5],
  };
  const MK_KEY = [3, 5];            // МК: Latin/Cyrillic switch (Pravetz-only key)
  const SHIFT_KEY = [4, 4];
  // Cyrillic letters that are not on a Latin letter key (KOI-7 positions)
  const CYR_EXTRA = { 'ш': '{', 'щ': '}', 'ч': '~', 'ю': '`', 'э': '|', 'Ш': '{', 'Щ': '}', 'Ч': '~', 'Ю': '`', 'Э': '|' };

  const held = new Map();           // code -> { pos, forceShift }
  let typing = [];                  // queued automatic key presses: { keys:[[r,c]...], frames }

  function applyKeys() {
    machine.clearKeys();
    let force = null, physShift = false;
    for (const h of held.values()) {
      if (h.isShift) { physShift = true; continue; }
      machine.setKey(h.pos[0], h.pos[1], true);
      if (h.forceShift !== null) force = h.forceShift;
    }
    const shift = force !== null ? force : physShift;
    if (shift) machine.setKey(SHIFT_KEY[0], SHIFT_KEY[1], true);
    if (typing.length && typing[0].started) for (const k of typing[0].keys) machine.setKey(k[0], k[1], true);
  }

  function keyFromEvent(e) {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') return { pos: PHYS[e.code], forceShift: null, isShift: true };
    if (PHYS[e.code]) return { pos: PHYS[e.code], forceShift: null };
    let ch = e.key;
    if (ch && ch.length === 1) {
      if (CYR_EXTRA[ch]) ch = CYR_EXTRA[ch];
      const k = charMap.get(ch);
      if (k) return { pos: [k[0], k[1]], forceShift: !!k[2] };
    }
    return null;
  }

  function isTypingInField(e) {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && t.type !== 'file';
  }

  // Key events are applied at frame boundaries, and every key stays down for at least
  // MIN_HOLD frames, so the ROM (which scans the keyboard 100×/s) never misses a quick tap.
  const MIN_HOLD = 3;
  const keyEvents = [];             // { down, code, k }
  const downAt = new Map();         // code -> frame number when pressed
  function processKeyEvents() {
    let changed = false;
    while (keyEvents.length) {
      const ev = keyEvents[0];
      if (ev.down) {
        held.set(ev.code, ev.k); downAt.set(ev.code, machine.frameCount);
      } else {
        const t = downAt.get(ev.code);
        if (t !== undefined && machine.frameCount - t < MIN_HOLD) break;   // keep it down a bit longer
        held.delete(ev.code); downAt.delete(ev.code);
      }
      keyEvents.shift(); changed = true;
    }
    if (changed) applyKeys();
  }

  document.addEventListener('keydown', (e) => {
    if (isTypingInField(e) || e.metaKey) return;
    if (e.code === 'F8') { togglePause(); e.preventDefault(); return; }
    if (e.code === 'F9') { toggleTurbo(); e.preventDefault(); return; }
    if (e.code === 'CapsLock') { tapMk(); e.preventDefault(); return; }
    if (!running) return;
    const k = keyFromEvent(e);
    if (!k) return;
    e.preventDefault();
    if (e.repeat) return;
    keyEvents.push({ down: true, code: e.code, k });
  });
  document.addEventListener('keyup', (e) => {
    if (e.code === 'CapsLock') { tapMk(); return; }   // macOS sends one event per Caps Lock toggle
    keyEvents.push({ down: false, code: e.code });
  });
  window.addEventListener('blur', () => { keyEvents.length = 0; held.clear(); downAt.clear(); applyKeys(); });

  // Queue keys typed automatically (CLOAD"", RUN, МК), ~3 frames down, 3 frames up each.
  function queueKeys(keysList) {
    for (const keys of keysList) { typing.push({ keys, frames: 3 }); typing.push({ keys: [], frames: 3 }); }
  }
  function queueText(text) {
    const list = [];
    for (const ch of text) {
      if (ch === '\n') { list.push([PHYS.Enter]); continue; }
      const k = charMap.get(ch);
      if (!k) continue;
      list.push(k[2] ? [[k[0], k[1]], SHIFT_KEY] : [[k[0], k[1]]]);
    }
    queueKeys(list);
  }
  // While the DOS works the disk it ignores the keyboard, so auto-typing waits for the motor
  // to stop (and a few frames more) before pressing the next key.
  let diskIdle = 0;
  function tickTyping() {
    const busy = machine.fdc && machine.fdc.drives.some((d) => d.motorOn && d.image);
    diskIdle = busy ? 0 : diskIdle + 1;
    if (!typing.length) return;
    // the next key goes down only now (not when the previous one is released), so a key
    // never stays down while the typing waits for the disk and starts repeating
    if (!typing[0].started && typing[0].keys.length && diskIdle < 15) return;
    typing[0].started = true;
    applyKeys();
    if (--typing[0].frames <= 0) { typing.shift(); applyKeys(); }
  }
  function tapMk() { if (running) queueKeys([[MK_KEY]]); }

  // ------------------------------------------------------------ main loop
  let lastTime = 0, acc = 0, fpsFrames = 0, fpsTime = 0;
  const FRAME_MS = 20;
  let afterLoad = null;   // { waitFrames, text } — type text once the tape is loaded

  function frame() {
    processKeyEvents();
    tickTyping();
    machine.runFrame();
    if (afterLoad && machine.tape && machine.tapePos >= machine.tape.length) {
      if (--afterLoad.waitFrames <= 0) { queueText(afterLoad.text); afterLoad = null; }
    }
  }

  // Emulation is timed with setInterval (keeps going in background tabs, where browsers
  // throttle timers and pause requestAnimationFrame); drawing happens in requestAnimationFrame.
  let dirty = false;
  function render() {
    requestAnimationFrame(render);
    if (dirty) { draw(); dirty = false; }
  }
  function tick() {
    const t = performance.now();
    if (!running || paused) { lastTime = t; return; }
    if (!lastTime) lastTime = t;
    acc += Math.min(t - lastTime, 1000);
    lastTime = t;
    if (turbo) {
      const end = performance.now() + 12;
      let n = 0;
      while (performance.now() < end && n < 60) { frame(); n++; }
      fpsFrames += n; acc = 0;
    } else {
      while (acc >= FRAME_MS) { acc -= FRAME_MS; frame(); fpsFrames++; }
    }
    dirty = true;
    if (document.hidden) { draw(); dirty = false; }
    updateLeds();
    if (t - fpsTime > 1000) {
      const speed = Math.round(fpsFrames * 1000 / (t - fpsTime) / 50 * 100);
      const d = machine.fdc.drive;
      $('status').textContent = (paused ? 'пауза' : speed + '% скорост') +
        (machine.tape ? ` · касета ${Math.min(100, Math.round(machine.tapePos / machine.tape.length * 100))}%` : '') +
        (d.motorOn && d.image ? ` · ${'AB'[machine.fdc.current]}: писта ${d.halfTrack >> 1}` : '');
      fpsFrames = 0; fpsTime = t;
      updateMkButton();
    }
  }

  function updateMkButton() {
    const cyr = !(machine.ram[0x020C] & 0x80);
    const b = $('btnMk');
    b.textContent = cyr ? 'МК: КИР' : 'МК: ЛАТ';
    b.classList.toggle('on', cyr);
  }

  // ------------------------------------------------------------ power, programs
  function powerOn() {
    if (!running) { running = true; $('overlay').hidden = true; }
    startAudio();
    canvas.focus();
  }

  function coldStart(fastBoot) {
    typing = []; afterLoad = null; held.clear(); keyEvents.length = 0; downAt.clear();
    machine.insertTape(null); machine.tape = null;
    machine.clearKeys();
    machine.reset(true);
    if (fastBoot) {
      const out = machine.audioOut; machine.audioOut = null;
      for (let i = 0; i < 180; i++) machine.runFrame();       // boot to the "ГОТОВ" prompt
      machine.audioOut = out;
    }
    draw();
  }

  function loadTape(bytes, label, run) {
    powerOn();
    coldStart(true);
    machine.insertTape(bytes);
    queueText('CLOAD""\n');
    if (run) afterLoad = { waitFrames: 50, text: run + '\n' };
    $('now').innerHTML = `Зарежда се: <b>${escapeHtml(label)}</b>`;
    machine.onTapeEnd = () => { $('now').innerHTML = `Заредено: <b>${escapeHtml(label)}</b>`; };
    updateMkButton();
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function selectProgram(item) {
    if (item.type === 'disk') {
      if (!bootDisk(b64ToBytes(item.data), item.title, { driveB: item.drive === 'B', cmd: item.cmd })) return;
    } else {
      loadTape(b64ToBytes(item.data), item.title, item.run);
    }
    current = item;
    document.querySelectorAll('.card').forEach((c) => c.classList.toggle('active', c.dataset.id === item.id));
  }

  // ------------------------------------------------------------ floppy drives
  // Disk contents survive page reloads (IndexedDB), so programs saved with SAVE are kept.
  const DB_NAME = 'pravetz8d', DB_STORE = 'drives';
  function db() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no IndexedDB'));
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(DB_STORE);
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  function dbPut(key, value) {
    return db().then((d) => new Promise((res) => {
      const tx = d.transaction(DB_STORE, 'readwrite');
      value === null ? tx.objectStore(DB_STORE).delete(key) : tx.objectStore(DB_STORE).put(value, key);
      tx.oncomplete = res; tx.onerror = res;
    })).catch(() => {});
  }
  function dbGet(key) {
    return db().then((d) => new Promise((res) => {
      const r = d.transaction(DB_STORE).objectStore(DB_STORE).get(key);
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    })).catch(() => null);
  }
  function saveDrive(n) {
    const d = machine.fdc.drives[n];
    dbPut('drive' + n, d.image ? { name: d.name, image: d.image, modified: d.modified } : null);
  }

  function insertDisk(n, bytes, name) {
    try { machine.fdc.drives[n].insert(bytes, name, false); }
    catch (e) { alert(e.message); return false; }
    saveDrive(n); renderDrives();
    return true;
  }
  function confirmReplace(n) {
    const d = machine.fdc.drives[n];
    d.flush();
    return !(d.image && d.modified) ||
      confirm(`Дискетата в устройство ${'AB'[n]} („${d.name}“) има записани промени. Да се замени ли? (Изтеглете я първо с ⬇, ако искате да я запазите.)`);
  }
  // Insert a disk in drive A, restart and type CALL#320 to boot 8D-DOS.
  // Boot 8D-DOS from a disk in A:. A data disk without DOS (opts.driveB) goes into B:
  // with the 8D DOS 1.30 system disk in A:. opts.cmd is typed once the DOS is loaded.
  function bootDisk(bytes, label, opts = {}) {
    if (!confirmReplace(0) || (opts.driveB && !confirmReplace(1))) return false;
    powerOn();
    coldStart(true);
    if (opts.driveB) {
      const dos = SOFTWARE.find((p) => p.id === 'dos130');
      if (!insertDisk(0, b64ToBytes(dos.data), dos.title) || !insertDisk(1, bytes, label)) return false;
    } else if (!insertDisk(0, bytes, label)) return false;
    queueText('CALL#320\n' + (opts.cmd ? opts.cmd + '\n' : ''));
    $('now').innerHTML = opts.driveB
      ? `Дискета: <b>${escapeHtml(label)}</b> в устройство B: (DOS е в A:). Команди за B: <b>DIR2</b>, <b>-ИМЕ,D2</b>, <b>LOAD ИМЕ,D2</b>.`
      : `Дискета: <b>${escapeHtml(label)}</b> — зарежда се 8D-DOS (CALL#320). След това: DIR, <b>-ИМЕ</b> пуска програма, LOAD, SAVE…`;
    updateMkButton();
    return true;
  }

  function downloadDisk(n) {
    const d = machine.fdc.drives[n];
    if (!d.image) return;
    d.flush();
    const blob = new Blob([d.image], { type: 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (d.name || 'disk').replace(/\.dsk$/i, '').replace(/[^\wа-яА-Я .-]+/g, '_') + '.dsk';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function renderDrives() {
    const box = $('drives'); box.innerHTML = '';
    machine.fdc.drives.forEach((d, n) => {
      const el = document.createElement('div');
      el.className = 'drive';
      el.innerHTML = `
        <div class="drive-top"><span class="letter">${'AB'[n]}:</span><span class="slot"></span><span class="led" id="led${n}" title="Моторът работи"></span></div>
        <div class="name">${d.image ? escapeHtml(d.name) + (d.modified ? ' <small>· променена</small>' : '') : '<small>няма дискета</small>'}</div>
        <div class="acts">
          ${n === 0 ? `<button data-act="boot" ${d.image ? '' : 'disabled'} title="Рестарт и CALL#320">▶ DOS</button>` : ''}
          <label class="btn" title="Поставяне на .DSK образ (143360 байта)">Постави…<input type="file" accept=".dsk,.DSK" hidden data-act="file"></label>
          <button data-act="new" title="Нова дискета с 8D DOS 1.30 (507 свободни сектора)">Нова</button>
          <button data-act="download" ${d.image ? '' : 'disabled'} title="Изтегляне на образа като .DSK">⬇</button>
          <button data-act="eject" ${d.image ? '' : 'disabled'} title="Изваждане">⏏</button>
        </div>`;
      el.querySelector('[data-act="file"]').addEventListener('change', (e) => {
        const f = e.target.files[0]; e.target.value = '';
        if (f && confirmReplace(n)) f.arrayBuffer().then((b) => insertDisk(n, new Uint8Array(b), f.name));
      });
      el.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const act = b.dataset.act;
        if (act === 'boot') {
          powerOn(); coldStart(true); queueText('CALL#320\n');
          $('now').innerHTML = `Зарежда се 8D-DOS от <b>${escapeHtml(d.name)}</b>…`;
        } else if (act === 'new') {
          if (!confirmReplace(n)) return;
          const tpl = SOFTWARE.find((s) => s.id === 'dos130');
          let k = 1; while (machine.fdc.drives.some((x) => x.name === `Нова дискета ${k}`)) k++;
          insertDisk(n, b64ToBytes(tpl.data), `Нова дискета ${k}`);
        } else if (act === 'download') {
          downloadDisk(n);
        } else if (act === 'eject') {
          if (!confirmReplace(n)) return;
          d.eject(); saveDrive(n); renderDrives();
        }
        canvas.focus();
      }));
      box.appendChild(el);
    });
  }
  const ledState = [false, false];
  function updateLeds() {
    machine.fdc.drives.forEach((d, n) => {
      const on = !!(d.motorOn && d.image && machine.fdc.current === n);
      if (on !== ledState[n]) { ledState[n] = on; const l = $('led' + n); if (l) l.classList.toggle('on', on); }
    });
  }
  machine.fdc.drives.forEach((d, n) => { d.onChange = () => { saveDrive(n); renderDrives(); }; });
  // restore the disks from the previous visit
  Promise.all([0, 1].map((n) => dbGet('drive' + n).then((v) => {
    if (v && v.image) {
      try { machine.fdc.drives[n].insert(new Uint8Array(v.image), v.name, false); machine.fdc.drives[n].modified = !!v.modified; } catch (e) { /* ignore */ }
    }
  }))).then(renderDrives);

  // ------------------------------------------------------------ controls
  function togglePause() {
    paused = !paused;
    $('btnPause').classList.toggle('on', paused);
    $('btnPause').textContent = paused ? '▶ Продължи' : '⏸ Пауза';
    if (audioCtx) paused ? audioCtx.suspend() : audioCtx.resume();
  }
  function toggleTurbo() { turbo = !turbo; $('btnTurbo').classList.toggle('on', turbo); }

  $('overlay').addEventListener('click', () => { powerOn(); });
  canvas.addEventListener('click', () => { powerOn(); });
  $('btnReset').addEventListener('click', () => { powerOn(); coldStart(false); current = null;
    $('now').textContent = 'Студен старт.'; document.querySelectorAll('.card.active').forEach((c) => c.classList.remove('active')); });
  $('btnNmi').addEventListener('click', () => { powerOn(); machine.nmi(); canvas.focus(); });
  $('btnMk').addEventListener('click', () => { powerOn(); tapMk(); canvas.focus(); });
  $('btnPause').addEventListener('click', () => { togglePause(); canvas.focus(); });
  $('btnTurbo').addEventListener('click', () => { toggleTurbo(); canvas.focus(); });
  $('btnSound').addEventListener('click', () => {
    soundOn = !soundOn;
    $('btnSound').textContent = soundOn ? '🔊 Звук' : '🔇 Без звук';
    if (!soundOn) { rHead = rTail = 0; }
    canvas.focus();
  });
  $('btnScan').addEventListener('click', () => {
    $('screenWrap').classList.toggle('scan'); $('btnScan').classList.toggle('on'); canvas.focus();
  });
  $('btnFull').addEventListener('click', () => {
    const w = $('screenWrap');
    if (document.fullscreenElement) document.exitFullscreen(); else w.requestFullscreen && w.requestFullscreen();
    canvas.focus();
  });

  function openFile(file) {
    if (!file) return;
    file.arrayBuffer().then((buf) => {
      const bytes = new Uint8Array(buf);
      const isDisk = /\.dsk$/i.test(file.name) || bytes.length === DSK_IMAGE_SIZE;
      if (isDisk ? !bootDisk(bytes, file.name) : (loadTape(bytes, file.name, null), false)) return;
      current = null;
      document.querySelectorAll('.card.active').forEach((c) => c.classList.remove('active'));
    });
  }
  $('fileTap').addEventListener('change', (e) => { openFile(e.target.files[0]); e.target.value = ''; });
  const wrap = $('screenWrap');
  wrap.addEventListener('dragover', (e) => { e.preventDefault(); wrap.classList.add('dragging'); });
  wrap.addEventListener('dragleave', () => wrap.classList.remove('dragging'));
  wrap.addEventListener('drop', (e) => {
    e.preventDefault(); wrap.classList.remove('dragging');
    openFile(e.dataTransfer.files[0]);
  });

  // ------------------------------------------------------------ library
  const CATS = ['Всички', 'Игри', 'Касета „Електрон“', 'Нови игри', 'Обучение', 'Програми', 'Дискети'];
  let cat = 'Всички', query = '';

  function renderTabs() {
    const tabs = $('tabs'); tabs.innerHTML = '';
    for (const c of CATS) {
      const n = c === 'Всички' ? SOFTWARE.length : SOFTWARE.filter((s) => s.category === c).length;
      if (!n) continue;
      const b = document.createElement('button');
      b.textContent = `${c} (${n})`;
      b.classList.toggle('on', c === cat);
      b.addEventListener('click', () => { cat = c; renderTabs(); renderList(); });
      tabs.appendChild(b);
    }
  }

  function renderList() {
    const list = $('list'); list.innerHTML = '';
    const q = query.trim().toLowerCase();
    const items = SOFTWARE.filter((s) => (cat === 'Всички' || s.category === cat) &&
      (!q || (s.title + ' ' + s.author + ' ' + s.description).toLowerCase().includes(q)));
    for (const s of items) {
      const el = document.createElement('div');
      el.className = 'card' + (current && current.id === s.id ? ' active' : '');
      el.dataset.id = s.id;
      el.innerHTML = `
        ${s.thumb ? `<img src="${s.thumb}" alt="" loading="lazy">` : '<img alt="">'}
        <div>
          <h3>${escapeHtml(s.title)}</h3>
          <div class="meta">${escapeHtml(s.author || '')}${s.author ? ' · ' : ''}${(s.size / 1024).toFixed(1)} KB</div>
          <p>${escapeHtml(s.description)}</p>
          <div class="src">Източник: <a href="${s.sourceUrl}" target="_blank" rel="noopener">${escapeHtml(s.sourceName)}</a></div>
        </div>`;
      el.addEventListener('click', (e) => { if (e.target.tagName !== 'A') selectProgram(s); });
      list.appendChild(el);
    }
    if (!items.length) list.innerHTML = '<div class="empty">Няма намерени програми.</div>';
    $('libCount').textContent = `· ${SOFTWARE.length} програми`;
  }
  $('search').addEventListener('input', (e) => { query = e.target.value; renderList(); });

  // ------------------------------------------------------------ start
  coldStart(true);
  renderTabs(); renderList();
  setInterval(tick, 10);
  requestAnimationFrame(render);
  window.pravetz = { machine, loadTape, selectProgram, queueText, bootDisk };   // for debugging in the console
})();
