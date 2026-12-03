// Builds an 8D-DOS disk the way it would have been done on a real Правец 8Д:
// boots 8D DOS 1.30 from a fresh system disk, loads every program from its tape image
// with CLOAD and writes it to the disk with SAVE.  BASIC programs can also be typed in.
//
//   node tools/make_disk.js disks/plans/<plan>.json disks/<id>.dsk
//
// Plan: { "title": "...", "files": [
//   { "tap": "software/x.tap", "block": 0, "name": "NAME", "patch": ["0 ..."] },   // CLOAD + SAVE
//   { "basic": ["10 ...", "20 ..."], "name": "MENU" } ] }                           // typed in + SAVE
// Machine code blocks are saved as SAVE NAME,A#start,E#end (type C); BASIC as SAVE NAME (type B).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
global.CPU6502 = require(ROOT + '/js/cpu6502.js').CPU6502;
global.PravetzDiskController = require(ROOT + '/js/disk.js').PravetzDiskController;
const { Pravetz8D } = require(ROOT + '/js/machine.js');

const [planFile, outFile] = process.argv.slice(2);
const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));

// --- tape blocks
function tapBlocks(d) {
  const out = []; let i = 0;
  for (;;) {
    let j = i;
    while (j + 3 < d.length && !(d[j] === 0x16 && d[j + 1] === 0x16 && d[j + 2] === 0x16 && d[j + 3] === 0x24)) j++;
    if (j + 3 >= d.length) break;
    const h = d.subarray(j + 4, j + 13); i = j + 13;
    while (d[i] !== 0) i++;
    i++;
    const basic = h[2] === 0, start = h[6] << 8 | h[7], end = h[4] << 8 | h[5];
    const data = new Uint8Array(end - start + 1); data.set(d.subarray(i, i + data.length));
    out.push({ basic, start, end, data }); i += end - start + 1;
  }
  return out;
}
// one block as a stand-alone tape without auto-run, so CLOAD just loads it
function singleTap(b) {
  const hdr = [0x16, 0x16, 0x16, 0x24, 0, 0, b.basic ? 0 : 0x80, 0, b.end >> 8, b.end & 255, b.start >> 8, b.start & 255, 0, 0];
  const t = new Uint8Array(hdr.length + b.data.length); t.set(hdr); t.set(b.data, hdr.length); return t;
}

// --- machine
const m = new Pravetz8D(fs.readFileSync(ROOT + '/roms/pravetzt.rom'), fs.readFileSync(ROOT + '/roms/8dos.rom'));
m.reset(true);
const cm = m.buildCharMap();
const MK = [3, 5];
const CY = 'ЮАБЦДЕФГХИЙКЛМНОПЯРСТУЖВЬЪЗШЭЩЧ';
const frames = (n) => { for (let i = 0; i < n; i++) m.runFrame(); };
const busy = () => m.fdc.drives.some((d) => d.motorOn && d.image);
const idle = () => { let n = 0, f = 0; while (n < 25 && f < 20000) { m.runFrame(); f++; n = busy() ? 0 : n + 1; } };
// SHIFT goes down a little before the key and comes up after it, as a person would type
const press = (r, c, s) => {
  if (s) { m.setKey(4, 4, true); frames(2); }
  m.setKey(r, c, true); frames(3); m.setKey(r, c, false);
  if (s) { frames(2); m.setKey(4, 4, false); }
  frames(3);
};
const latin = () => (m.ram[0x020C] & 0x80) !== 0;
function type(text) {
  for (const ch of text) {
    if (ch === '\n') { press(7, 5); frames(10); idle(); continue; }
    const ci = CY.indexOf(ch);
    if (ci >= 0) {                         // Cyrillic letter: МК, then the Latin key in the same place
      if ('ЮШЭЩЧ'.includes(ch)) throw new Error('unsupported letter ' + ch);
      if (latin()) press(MK[0], MK[1]);
      const k = cm.get(String.fromCharCode(0x40 + ci));
      press(k[0], k[1], false);
      continue;
    }
    if (!latin()) press(MK[0], MK[1]);
    const k = cm.get(ch);
    if (!k) throw new Error('no key for ' + JSON.stringify(ch));
    press(k[0], k[1], k[2]);
  }
}
const screen = () => {
  let s = '';
  for (let r = 0; r < 28; r++) {
    let l = '';
    for (let c = 0; c < 40; c++) { const b = m.ram[0xBB80 + r * 40 + c] & 0x7f; l += b < 32 ? ' ' : (b >= 0x60 && b < 0x7f ? CY[b - 0x60] : String.fromCharCode(b)); }
    if (l.trim()) s += l.trimEnd() + '\n';
  }
  return s;
};
const lastLines = (n) => screen().trimEnd().split('\n').slice(-n).join('\n');
const hex = (v) => v.toString(16).toUpperCase();

// Type one program line and check it with LIST; retype it if a key was misread.
function listed(num) {
  type('CLS\n');
  type('LIST ' + num + '\n');
  let text = '';
  for (let r = 1; r < 28; r++) {
    let l = '';
    for (let c = 2; c < 40; c++) { const b = m.ram[0xBB80 + r * 40 + c] & 0x7f; l += b < 32 ? ' ' : (b >= 0x60 && b < 0x7f ? CY[b - 0x60] : String.fromCharCode(b)); }
    if (!l.trim()) continue;
    if (/^(LIST|ГОТОВ)/.test(l.trim())) { if (text) break; else continue; }
    text += l;
  }
  return text.replace(/\s+/g, ' ').trim();
}
function typeLine(line) {
  const want = line.replace(/\s+/g, ' ').trim();
  for (let attempt = 0; attempt < 4; attempt++) {
    type(line + '\n');
    const got = listed(line.split(' ')[0]);
    if (got === want) return;
    console.error('retyping line, got: ' + got);
  }
  throw new Error('could not type: ' + line);
}

frames(180);
const base = fs.readFileSync(ROOT + '/disks/dos130.dsk');
m.insertDisk(0, base, plan.title, false);
type('CALL#320\n'); frames(100);

for (const f of plan.files) {
  type('NEW\n');
  let saveCmd;
  if (f.basic) {
    for (const line of f.basic) typeLine(line);
    saveCmd = 'SAVE ' + f.name;
  } else {
    const b = tapBlocks(fs.readFileSync(path.join(ROOT, f.tap)))[f.block || 0];
    m.insertTape(singleTap(b));
    type('CLOAD""\n');
    while (m.tapePos < m.tape.length) m.runFrame();
    frames(60);
    for (const line of f.patch || []) typeLine(line);
    saveCmd = b.basic ? 'SAVE ' + f.name : `SAVE ${f.name},A#${hex(b.start)},E#${hex(b.end)}`;
  }
  type(saveCmd + '\n'); frames(30);
  const out = lastLines(3);
  if (/ERROR|FULL|SYNTAX|ГРЕШКА/.test(out)) { console.error(out); throw new Error('saving ' + f.name + ' failed'); }
  console.log('saved', f.name);
}
type('DIR\n'); frames(50);
console.log(screen());
const d = m.fdc.drives[0]; d.flush();
fs.writeFileSync(outFile, d.image);
console.log('written', outFile);
