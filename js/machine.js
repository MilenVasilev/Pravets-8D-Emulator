// Правец 8Д (Oric Atmos compatible) machine: RAM/ROM, VIA 6522, AY-3-8912, ULA video,
// keyboard matrix and a fast tape loader that traps the ROM's cassette routines.
'use strict';

const CPU_HZ = 1000000;
const CYCLES_PER_FRAME = 312 * 64;   // 50 Hz PAL frame
const SCREEN_W = 240, SCREEN_H = 224;

// ROM entry points used by the fast tape loader (Pravetz 8D ROM, from Oricutron's pravetzt.pch)
const TAPE_GETSYNC_PC = 0xE735, TAPE_GETSYNC_END = 0xE759;
const TAPE_READBYTE_PC = 0xE6C9, TAPE_READBYTE_END = 0xE6FB;
const TAPE_BYTE_ADDR = 0x002F, TAPE_ZERO_ADDR = 0x02B1;

const PALETTE = [
  [0, 0, 0], [255, 0, 0], [0, 255, 0], [255, 255, 0],
  [0, 0, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255],
];

// ---------------------------------------------------------------- VIA 6522
class VIA {
  constructor(m) {
    this.m = m;
    this.orb = 0; this.ora = 0; this.ddrb = 0; this.ddra = 0;
    this.t1c = 0xFFFF; this.t1l = 0xFFFF; this.t1run = false;
    this.t2c = 0xFFFF; this.t2ll = 0xFF; this.t2run = false;
    this.sr = 0; this.acr = 0; this.pcr = 0; this.ifr = 0; this.ier = 0;
  }
  updateIrq() {
    const active = (this.ifr & this.ier & 0x7F) !== 0;
    if (active) this.ifr |= 0x80; else this.ifr &= 0x7F;
    this.m.cpu.irqLine = active ? 1 : 0;
  }
  setFlag(b) { this.ifr |= b; this.updateIrq(); }
  clearFlag(b) { this.ifr &= ~b; this.updateIrq(); }

  tick(cycles) {
    this.t1c -= cycles;
    while (this.t1c < 0) {
      if (this.t1run) {
        this.setFlag(0x40);
        if (!(this.acr & 0x40)) this.t1run = false;   // one-shot
      }
      this.t1c += (this.acr & 0x40) ? this.t1l + 2 : 0x10000;
    }
    this.t2c -= cycles;
    if (this.t2c < 0) {
      if (this.t2run) { this.setFlag(0x20); this.t2run = false; }
      this.t2c &= 0xFFFF;
    }
  }

  portBInput() {
    const m = this.m;
    // PB3 = key sense: a key in the selected row whose column is enabled (0) on AY port A
    const row = this.orb & 7;
    let sense = 0;
    if ((m.ay.regs[7] & 0x40) && (m.keyMatrix[row] & (~m.ay.regs[14] & 0xFF))) sense = 0x08;
    return sense;
  }

  read(r) {
    switch (r) {
      case 0x0: this.clearFlag(0x18); return (this.orb & this.ddrb) | (this.portBInput() & ~this.ddrb & 0xFF);
      case 0x1: this.clearFlag(0x03); return this.portARead();
      case 0x2: return this.ddrb;
      case 0x3: return this.ddra;
      case 0x4: this.clearFlag(0x40); return this.t1c & 0xFF;
      case 0x5: return (this.t1c >> 8) & 0xFF;
      case 0x6: return this.t1l & 0xFF;
      case 0x7: return (this.t1l >> 8) & 0xFF;
      case 0x8: this.clearFlag(0x20); return this.t2c & 0xFF;
      case 0x9: return (this.t2c >> 8) & 0xFF;
      case 0xA: this.clearFlag(0x04); return this.sr;
      case 0xB: return this.acr;
      case 0xC: return this.pcr;
      case 0xD: return this.ifr;
      case 0xE: return this.ier | 0x80;
      case 0xF: return this.portARead();
    }
    return 0xFF;
  }
  portARead() {
    const ay = this.m.ay;
    let input = 0xFF;
    if (ay.bc1 && !ay.bdir) input = ay.readReg();
    return (this.ora & this.ddra) | (input & ~this.ddra & 0xFF);
  }

  write(r, v) {
    switch (r) {
      case 0x0: this.orb = v; this.clearFlag(0x18); break;
      case 0x1: this.ora = v; this.clearFlag(0x03); this.m.ay.busUpdate(); break;
      case 0x2: this.ddrb = v; break;
      case 0x3: this.ddra = v; break;
      case 0x4: case 0x6: this.t1l = (this.t1l & 0xFF00) | v; break;
      case 0x5:
        this.t1l = (this.t1l & 0x00FF) | (v << 8);
        this.t1c = this.t1l; this.t1run = true; this.clearFlag(0x40); break;
      case 0x7: this.t1l = (this.t1l & 0x00FF) | (v << 8); this.clearFlag(0x40); break;
      case 0x8: this.t2ll = v; break;
      case 0x9: this.t2c = this.t2ll | (v << 8); this.t2run = true; this.clearFlag(0x20); break;
      case 0xA: this.sr = v; this.clearFlag(0x04); break;
      case 0xB: this.acr = v; break;
      case 0xC: this.pcr = v; this.m.ay.busUpdate(); break;
      case 0xD: this.ifr &= ~(v & 0x7F); this.updateIrq(); break;
      case 0xE:
        if (v & 0x80) this.ier |= v & 0x7F; else this.ier &= ~v & 0x7F;
        this.updateIrq(); break;
      case 0xF: this.ora = v; this.m.ay.busUpdate(); break;
    }
  }
}

// ---------------------------------------------------------------- AY-3-8912
const AY_VOL = [0, 0.0137, 0.0205, 0.0291, 0.0423, 0.0618, 0.0847, 0.1369,
  0.1691, 0.2647, 0.3527, 0.4499, 0.5704, 0.6873, 0.8482, 1.0];
const AY_MASK = [0xFF, 0x0F, 0xFF, 0x0F, 0xFF, 0x0F, 0x1F, 0xFF, 0x1F, 0x1F, 0x1F, 0xFF, 0xFF, 0x0F, 0xFF, 0xFF];

class AY8912 {
  constructor(m) {
    this.m = m;
    this.regs = new Uint8Array(16);
    this.latch = 0; this.bc1 = 0; this.bdir = 0;
    this.toneCnt = [0, 0, 0]; this.toneOut = [0, 0, 0];
    this.noiseCnt = 0; this.rng = 1; this.noiseOut = 0;
    this.envCnt = 0; this.envStep = 0; this.envHold = false; this.envVol = 0;
    this.sampleRate = 44100;
    this.step16 = CPU_HZ / 16 / this.sampleRate;
  }
  setSampleRate(sr) { this.sampleRate = sr; this.step16 = CPU_HZ / 16 / sr; }

  busUpdate() {
    const pcr = this.m.via.pcr;
    this.bc1 = (pcr & 0x0E) === 0x0E ? 1 : 0;     // CA2 manual high
    this.bdir = (pcr & 0xE0) === 0xE0 ? 1 : 0;    // CB2 manual high
    const data = this.m.via.ora;
    if (this.bdir && this.bc1) this.latch = data & 0x0F;
    else if (this.bdir && !this.bc1) this.writeReg(this.latch, data);
  }
  readReg() { return this.regs[this.latch]; }
  writeReg(r, v) {
    this.regs[r] = v & AY_MASK[r];
    if (r === 13) { this.envStep = 0; this.envHold = false; this.envCnt = 0; this.updateEnv(); }
  }

  updateEnv() {
    const shape = this.regs[13];
    const attack = (shape & 4) !== 0;
    let s = this.envStep;          // 0..31 (first cycle 0..15, then repeats)
    if (s < 16) { this.envVol = attack ? s : 15 - s; return; }
    if (!(shape & 8)) { this.envVol = 0; return; }        // single cycle then 0
    if (shape & 1) {                                       // hold
      const alt = (shape & 2) !== 0;
      this.envVol = (attack !== alt) ? 15 : 0; return;
    }
    const cycle = (s >> 4) & 1;
    const up = (shape & 2) ? (attack !== (cycle === 1)) : attack;
    const p = s & 15;
    this.envVol = up ? p : 15 - p;
  }

  sample() {
    const r = this.regs, st = this.step16;
    for (let ch = 0; ch < 3; ch++) {
      const period = (r[ch * 2] | (r[ch * 2 + 1] << 8)) || 1;
      // tone counter runs at clock/8 and toggles every period: f = clock / (16 * period)
      this.toneCnt[ch] += st * 2;
      while (this.toneCnt[ch] >= period) { this.toneCnt[ch] -= period; this.toneOut[ch] ^= 1; }
    }
    const np = (r[6] & 0x1F) || 1;
    this.noiseCnt += st;
    while (this.noiseCnt >= np) {
      this.noiseCnt -= np;
      this.rng = (this.rng >> 1) | ((((this.rng) ^ (this.rng >> 3)) & 1) << 16);
      this.noiseOut = this.rng & 1;
    }
    const ep = (r[11] | (r[12] << 8)) || 1;
    this.envCnt += st;
    while (this.envCnt >= ep) {
      this.envCnt -= ep;
      this.envStep++;
      if (this.envStep >= 48) this.envStep -= 32;    // keep repeating shapes in range, parity preserved
      this.updateEnv();
    }
    let out = 0;
    const mix = r[7];
    for (let ch = 0; ch < 3; ch++) {
      const t = this.toneOut[ch] | ((mix >> ch) & 1);
      const n = this.noiseOut | ((mix >> (ch + 3)) & 1);
      if (t & n) {
        const a = r[8 + ch];
        out += (a & 0x10) ? AY_VOL[this.envVol] : AY_VOL[a & 0x0F];
      }
    }
    return out / 3;
  }
}

// ---------------------------------------------------------------- Machine
class Pravetz8D {
  constructor(romBytes, diskPromBytes) {
    this.rom = new Uint8Array(16384);
    this.rom.set(romBytes.subarray(0, 16384));
    // Floppy interface: controller at $0310-$031F, 2×256-byte boot PROM visible at $0320-$03FF,
    // $0380-$0383 switch the PROM page and the RAM overlay over $C000-$FFFF (used by 8D-DOS).
    this.diskProm = diskPromBytes ? new Uint8Array(diskPromBytes) : null;
    this.fdc = (this.diskProm && typeof PravetzDiskController !== 'undefined') ? new PravetzDiskController() : null;
    this.overlay = false;       // true: RAM instead of ROM at $C000-$FFFF
    this.promPage = 0;          // 0 or 0x100
    this.ram = new Uint8Array(65536);
    this.keyMatrix = new Uint8Array(8);
    this.cpu = new CPU6502((a) => this.read(a), (a, v) => this.write(a, v));
    this.via = new VIA(this);
    this.ay = new AY8912(this);
    this.cpu.trap = (pc) => this.trap(pc);
    if (this.fdc) this.fdc.clock = () => this.cpu.cycles;
    this.frameCount = 0;
    this.hires = false;
    this.pixels = new Uint32Array(SCREEN_W * SCREEN_H);
    this.audioOut = null;            // function(sample)
    this.audioAcc = 0;
    this.cyclesPerSample = CPU_HZ / 44100;
    this.tape = null; this.tapePos = 0;
    this.onTapeEnd = null;
    this.buildPalette();
  }

  buildPalette() {
    // RGBA in little-endian Uint32 (ABGR)
    this.pal = PALETTE.map(([r, g, b]) => (0xFF000000 | (b << 16) | (g << 8) | r) >>> 0);
  }

  setSampleRate(sr) { this.ay.setSampleRate(sr); this.cyclesPerSample = CPU_HZ / sr; }

  reset(cold) {
    if (cold) {
      // Power-on RAM pattern similar to real DRAM: blocks of 00/FF
      for (let i = 0; i < 65536; i++) this.ram[i] = (i & 0x80) ? 0xFF : 0x00;
      this.via = new VIA(this);
      this.ay = new AY8912(this); this.ay.setSampleRate(CPU_HZ / this.cyclesPerSample);
      this.hires = false;
    }
    this.overlay = false; this.promPage = 0;
    if (this.fdc) this.fdc.reset();
    this.cpu.irqLine = 0;
    this.cpu.reset();
  }

  nmi() { this.cpu.nmiPending = true; }   // the RESET button on the keyboard is wired to NMI

  read(a) {
    if (a >= 0xC000) return this.overlay ? this.ram[a] : this.rom[a - 0xC000];
    if ((a & 0xFF00) === 0x0300) {
      if (a < 0x0310) return this.via.read(a & 0x0F);
      if (!this.fdc) return this.ram[a];
      if (a < 0x0320) return this.fdc.read(a & 0x0F);
      return this.diskProm[a - 0x0300 + this.promPage];
    }
    return this.ram[a];
  }
  write(a, v) {
    if ((a & 0xFF00) === 0x0300) {
      if (a < 0x0310) { this.via.write(a & 0x0F, v); return; }
      this.ram[a] = v;
      if (!this.fdc) return;
      if (a < 0x0320) { this.fdc.write(a & 0x0F, v); return; }
      if (a >= 0x0380 && a <= 0x0383) { this.overlay = (a & 1) === 1; this.promPage = (a & 2) ? 0x100 : 0; }
      return;
    }
    this.ram[a] = v;     // writes under ROM land in RAM (overlay RAM)
  }

  insertDisk(drive, bytes, name, writeProtected) { this.fdc.drives[drive].insert(bytes, name, writeProtected); }

  // ---- fast tape loader traps
  insertTape(bytes) { this.tape = bytes; this.tapePos = 0; }
  trap(pc) {
    if (!this.tape || this.overlay) return false;   // only while the BASIC ROM is mapped in
    const cpu = this.cpu;
    if (pc === TAPE_GETSYNC_PC) {
      while (this.tapePos < this.tape.length && this.tape[this.tapePos] !== 0x16) this.tapePos++;
      if (this.tapePos >= this.tape.length) return false;   // no more data: let the ROM wait
      cpu.pc = TAPE_GETSYNC_END;                             // RTS
      return true;
    }
    if (pc === TAPE_READBYTE_PC) {
      // Inside a block (after getsync found it). Many .TAP files stop a byte or two short of
      // the end address in their header; give zeros so the load finishes instead of hanging.
      const real = this.tapePos < this.tape.length;
      const b = real ? this.tape[this.tapePos++] : 0;
      cpu.a = b; cpu.z = b === 0 ? 1 : 0; cpu.n = (b >> 7) & 1; cpu.c = 1;
      this.ram[TAPE_BYTE_ADDR] = b;
      this.ram[TAPE_ZERO_ADDR] = 0;
      cpu.pc = TAPE_READBYTE_END;                            // RTS
      if (real && this.tapePos >= this.tape.length && this.onTapeEnd) this.onTapeEnd();
      return true;
    }
    return false;
  }

  // ---- run one 50 Hz frame
  runFrame() {
    const cpu = this.cpu, via = this.via;
    const target = cpu.cycles + CYCLES_PER_FRAME;
    const out = this.audioOut;
    while (cpu.cycles < target) {
      const c = cpu.step();
      via.tick(c);
      if (out) {
        this.audioAcc += c;
        while (this.audioAcc >= this.cyclesPerSample) {
          this.audioAcc -= this.cyclesPerSample;
          out(this.ay.sample());
        }
      }
    }
    if (this.fdc) this.fdc.poll();
    this.frameCount++;
    this.renderScreen();
  }

  // ---- ULA video
  renderScreen() {
    const ram = this.ram, px = this.pixels, pal = this.pal;
    const blinkOff = (this.frameCount & 0x20) !== 0;
    let p = 0;
    for (let y = 0; y < SCREEN_H; y++) {
      let ink = 7, paper = 0, alt = false, dbl = false, blink = false;
      const hiresLine = this.hires && y < 200;
      const row = y >> 3;
      let addr;
      if (hiresLine) addr = 0xA000 + y * 40;
      else addr = this.hires ? 0xBF68 + (row - 25) * 40 : 0xBB80 + row * 40;
      let newHires = this.hires;
      for (let col = 0; col < 40; col++) {
        const b = ram[addr + col];
        const inv = b & 0x80 ? 7 : 0;
        const ch = b & 0x7F;
        let bits = 0;
        if ((ch & 0x60) === 0) {
          // serial attribute
          switch (ch & 0x18) {
            case 0x00: ink = ch & 7; break;
            case 0x08: alt = !!(ch & 1); dbl = !!(ch & 2); blink = !!(ch & 4); break;
            case 0x10: paper = ch & 7; break;
            case 0x18: newHires = !!(ch & 4); break;
          }
        } else if (hiresLine) {
          bits = ch & 0x3F;
        } else {
          let line = y & 7;
          if (dbl) line = ((row & 1) << 2) | (line >> 1);
          const cs = this.hires ? (alt ? 0x9C00 : 0x9800) : (alt ? 0xB800 : 0xB400);
          bits = ram[cs + ch * 8 + line] & 0x3F;
        }
        if (blink && blinkOff) bits = 0;
        const fg = pal[ink ^ inv], bg = pal[paper ^ inv];
        px[p] = bits & 0x20 ? fg : bg; px[p + 1] = bits & 0x10 ? fg : bg;
        px[p + 2] = bits & 0x08 ? fg : bg; px[p + 3] = bits & 0x04 ? fg : bg;
        px[p + 4] = bits & 0x02 ? fg : bg; px[p + 5] = bits & 0x01 ? fg : bg;
        p += 6;
      }
      this.hires = newHires;
    }
  }

  // ---- keyboard matrix helpers
  setKey(row, col, down) {
    if (down) this.keyMatrix[row] |= (1 << col);
    else this.keyMatrix[row] &= ~(1 << col);
  }
  clearKeys() { this.keyMatrix.fill(0); }

  // Build a char -> [row, col, shift] map from the ROM's own keyboard table ($FF78)
  buildCharMap() {
    const map = new Map();
    const t = 0x3F78;
    for (let shift = 1; shift >= 0; shift--) {
      for (let i = 0; i < 64; i++) {
        let v = this.rom[t + shift * 64 + i];
        if (!v) continue;
        const col = i >> 3, row = i & 7;
        if (!shift && (v & 0x80)) v = (v & 0x7F) & ~0x20;    // letter key, CAPS on -> uppercase
        map.set(String.fromCharCode(v & 0x7F), [row, col, shift]);
      }
    }
    return map;
  }
}

if (typeof module !== 'undefined') module.exports = { Pravetz8D, SCREEN_W, SCREEN_H, CYCLES_PER_FRAME };
