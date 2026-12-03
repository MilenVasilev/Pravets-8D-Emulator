// Правец 8Д floppy controller (Apple Disk II compatible, "8D-DOS") at $0310-$031F.
// Disk images are 143360-byte .dsk files: 35 tracks × 16 sectors × 256 bytes in DOS 3.3 order.
// Sectors are encoded on the fly into raw 6-and-2 GCR tracks; written tracks are decoded back.
'use strict';

const DSK_TRACKS = 35, DSK_SECTORS = 16, DSK_SECTOR_BYTES = 256;
const DSK_IMAGE_SIZE = DSK_TRACKS * DSK_SECTORS * DSK_SECTOR_BYTES;   // 143360
const RAW_SECTOR_BYTES = 374, RAW_TRACK_BYTES = 6200;

// physical sector -> logical sector in the image (DOS 3.3 skew)
const DSK_INTERLEAVE = [0, 7, 14, 6, 13, 5, 12, 4, 11, 3, 10, 2, 9, 1, 8, 15];

// 6-bit value -> disk byte, and the reverse
const GCR62 = [
  0x96, 0x97, 0x9a, 0x9b, 0x9d, 0x9e, 0x9f, 0xa6, 0xa7, 0xab, 0xac, 0xad, 0xae, 0xaf, 0xb2, 0xb3,
  0xb4, 0xb5, 0xb6, 0xb7, 0xb9, 0xba, 0xbb, 0xbc, 0xbd, 0xbe, 0xbf, 0xcb, 0xcd, 0xce, 0xcf, 0xd3,
  0xd6, 0xd7, 0xd9, 0xda, 0xdb, 0xdc, 0xdd, 0xde, 0xdf, 0xe5, 0xe6, 0xe7, 0xe9, 0xea, 0xeb, 0xec,
  0xed, 0xee, 0xef, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff,
];
const GCR62_INV = new Uint8Array(256);
GCR62.forEach((v, i) => { GCR62_INV[v] = i; });

class DiskDrive {
  constructor() {
    this.image = null;          // Uint8Array(143360) or null
    this.name = '';
    this.tracks = [];
    this.byte = 0; this.halfTrack = 0;
    this.motorOn = 0; this.select = 0; this.writeReady = 0x80;
    this.prot = 0;              // 0x80 = write protected
    this.volume = 254;
    this.dirty = false;         // raw tracks changed since last decode
    this.modified = false;      // image differs from what was inserted
    this.onChange = null;       // called after the DOS wrote to the disk and the image was updated
  }

  insert(bytes, name, writeProtected) {
    if (bytes.length !== DSK_IMAGE_SIZE) throw new Error('Образът трябва да е 143360 байта (35 писти × 16 сектора).');
    this.image = new Uint8Array(bytes);
    this.name = name || '';
    this.prot = writeProtected ? 0x80 : 0;
    this.tracks = [];
    for (let t = 0; t < DSK_TRACKS; t++) this.tracks.push(this.encodeTrack(t));
    this.byte = 0; this.halfTrack = 0; this.dirty = false; this.modified = false;
  }
  eject() { this.flush(); this.image = null; this.tracks = []; this.name = ''; }

  // Build one raw track: 16 sectors of 374 bytes, padded with sync bytes to 6200.
  encodeTrack(t) {
    const raw = new Uint8Array(RAW_TRACK_BYTES).fill(0xFF);
    let p = 0;
    const vol = this.volume;
    for (let s = 0; s < DSK_SECTORS; s++) {
      const start = p;
      for (let i = 0; i < 6; i++) raw[p++] = 0xFF;
      raw[p++] = 0xD5; raw[p++] = 0xAA; raw[p++] = 0x96;          // address prologue
      const check = vol ^ t ^ s;
      for (const v of [vol, t, s, check]) { raw[p++] = 0xAA | (v >> 1); raw[p++] = 0xAA | v; }
      raw[p++] = 0xDE; raw[p++] = 0xAA; raw[p++] = 0xEB;          // epilogue
      for (let i = 0; i < 5; i++) raw[p++] = 0xFF;
      raw[p++] = 0xD5; raw[p++] = 0xAA; raw[p++] = 0xAD;          // data prologue
      const off = (DSK_SECTORS * t + DSK_INTERLEAVE[s]) * DSK_SECTOR_BYTES;
      const sec = this.image.subarray(off, off + DSK_SECTOR_BYTES);
      // 342 six-bit values: 86 of packed low bits, then 256 of high six bits
      const nib = new Uint8Array(342);
      for (let i = 0; i < 0x56; i++) {
        const a = sec[i], b = sec[i + 0x56], c = i + 0xAC < 256 ? sec[i + 0xAC] : 0;
        nib[i] = ((a & 1) << 1) | ((a & 2) >> 1) | ((b & 1) << 3) | ((b & 2) << 1) | ((c & 1) << 5) | ((c & 2) << 3);
      }
      for (let i = 0; i < 256; i++) nib[0x56 + i] = sec[i] >> 2;
      let prev = 0;
      for (let i = 0; i < 342; i++) { raw[p++] = GCR62[(nib[i] ^ prev) & 0x3F]; prev = nib[i]; }
      raw[p++] = GCR62[prev & 0x3F];                                // checksum
      raw[p++] = 0xDE; raw[p++] = 0xAA; raw[p++] = 0xEB;
      p = start + RAW_SECTOR_BYTES;
    }
    return raw;
  }

  // Decode the raw tracks back into the sector image (after the DOS wrote to the disk).
  flush() {
    if (!this.dirty || !this.image) return;
    for (let t = 0; t < DSK_TRACKS; t++) this.decodeTrack(t);
    this.dirty = false; this.modified = true;
    if (this.onChange) this.onChange(this);
  }
  decodeTrack(t) {
    const raw = this.tracks[t], N = RAW_TRACK_BYTES;
    const at = (i) => raw[i % N];
    for (let i = 0; i < N; i++) {
      if (at(i) !== 0xD5 || at(i + 1) !== 0xAA || at(i + 2) !== 0x96) continue;
      const s = ((at(i + 7) << 1) | 1) & at(i + 8);
      // find the data field that follows
      let j = i + 11, limit = i + 60;
      while (j < limit && !(at(j) === 0xD5 && at(j + 1) === 0xAA && at(j + 2) === 0xAD)) j++;
      if (j >= limit || s >= DSK_SECTORS) continue;
      j += 3;
      const nib = new Uint8Array(342);
      let prev = 0;
      for (let k = 0; k < 342; k++) { prev ^= GCR62_INV[at(j + k)]; nib[k] = prev; }
      const sec = new Uint8Array(256);
      for (let k = 0; k < 256; k++) sec[k] = nib[0x56 + k] << 2;
      for (let k = 0; k < 0x56; k++) {
        const v = nib[k];
        sec[k] |= ((v & 1) << 1) | ((v & 2) >> 1);
        sec[k + 0x56] |= ((v & 4) >> 1) | ((v & 8) >> 3);
        if (k + 0xAC < 256) sec[k + 0xAC] |= ((v & 0x10) >> 3) | ((v & 0x20) >> 5);
      }
      this.image.set(sec, (DSK_SECTORS * t + DSK_INTERLEAVE[s]) * DSK_SECTOR_BYTES);
    }
  }

  advance() { if (this.motorOn) this.byte = (this.byte + 1) % RAW_TRACK_BYTES; }
  readByte() {
    if (!this.image) return 0xFF;
    this.advance();
    return this.tracks[this.halfTrack >> 1][this.byte];
  }
  writeByte(v) {
    this.advance();
    if (!this.image || this.prot || v < 0x96) return;
    this.tracks[this.halfTrack >> 1][this.byte] = v;
    this.dirty = true;
  }
}

// Like the real Disk II, the motor keeps spinning about a second after the "motor off"
// switch, so the DOS (which switches it off after every sector) finds it still running on
// the next call and does not wait for it to spin up again.
const MOTOR_OFF_DELAY = 1000000;   // CPU cycles (1 MHz)

class PravetzDiskController {
  constructor() {
    this.drives = [new DiskDrive(), new DiskDrive()];
    this.current = 0;
    this.clock = () => 0;          // set by the machine: returns the CPU cycle counter
    this.motorOffAt = 0;           // cycle when the delayed motor-off happens (0 = none)
  }
  get drive() { return this.drives[this.current]; }
  reset() {
    for (const d of this.drives) { d.motorOn = 0; d.select = 0; d.writeReady = 0x80; }
    this.motorOffAt = 0;
  }
  // stop the motor once the delay has passed (called on every access and once per frame)
  poll() {
    if (this.motorOffAt && this.clock() >= this.motorOffAt) {
      this.motorOffAt = 0;
      const d = this.drive;
      d.motorOn = 0; d.flush();
    }
  }

  read(a) {               // a = 0..15
    this.poll();
    this.switchAccess(a);
    if (a & 1) return 0;
    const d = this.drive;
    if (!d.writeReady) d.writeReady = 0x80;
    switch (d.select) {
      case 0: return d.readByte();
      case 1: return d.prot | d.motorOn;
      case 2: return d.writeReady;
    }
    return 0;
  }
  write(a, v) {
    this.poll();
    this.switchAccess(a);
    if (!(a & 1)) return;
    const d = this.drive;
    if (d.select === 3 && d.motorOn && d.writeReady) { d.writeByte(v); d.writeReady = 0; }
  }

  switchAccess(a) {
    const d = this.drive;
    switch (a) {
      case 0x8:
        if (d.motorOn && !this.motorOffAt) this.motorOffAt = this.clock() + MOTOR_OFF_DELAY;
        d.flush();
        break;
      case 0x9: d.motorOn = 0x20; this.motorOffAt = 0; break;
      case 0xA: case 0xB:
        if (this.current !== (a & 1)) {
          // the motor and Q6/Q7 latches belong to the controller: hand them to the new drive
          const n = this.drives[a & 1];
          n.motorOn = d.motorOn; n.select = d.select; n.writeReady = d.writeReady;
          d.motorOn = 0; d.flush(); this.current = a & 1;
        }
        break;
      case 0xC: d.select &= 0xFE; break;
      case 0xD: d.select |= 0x01; break;
      case 0xE: d.select &= 0xFD; break;
      case 0xF: d.select |= 0x02; break;
      default:
        if (a & 1) {     // stepper phase on: move head towards it
          const phase = (((a & 6) >> 1) + 4 - (d.halfTrack % 4)) % 4;
          if (phase === 1 && d.halfTrack < 2 * DSK_TRACKS - 2) d.halfTrack++;
          else if (phase === 3 && d.halfTrack > 0) d.halfTrack--;
        }
    }
  }
}

if (typeof module !== 'undefined') module.exports = { PravetzDiskController, DSK_IMAGE_SIZE };
