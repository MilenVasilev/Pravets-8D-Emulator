// MOS 6502 (NMOS) CPU core, including the stable undocumented opcodes.
'use strict';

class CPU6502 {
  constructor(read, write) {
    this.read = read;
    this.write = write;
    this.a = 0; this.x = 0; this.y = 0; this.sp = 0xFD; this.pc = 0;
    this.c = 0; this.z = 0; this.i = 1; this.d = 0; this.v = 0; this.n = 0;
    this.cycles = 0;      // total cycles executed
    this.irqLine = 0;     // level-triggered IRQ (bitmask of sources)
    this.nmiPending = false;
    this.trap = null;     // optional function(pc) -> true if it changed CPU state
  }

  reset() {
    this.sp = 0xFD; this.i = 1; this.d = 0;
    this.pc = this.read(0xFFFC) | (this.read(0xFFFD) << 8);
  }

  getP() {
    return (this.n << 7) | (this.v << 6) | 0x20 | (this.d << 3) | (this.i << 2) | (this.z << 1) | this.c;
  }
  setP(p) {
    this.n = (p >> 7) & 1; this.v = (p >> 6) & 1; this.d = (p >> 3) & 1;
    this.i = (p >> 2) & 1; this.z = (p >> 1) & 1; this.c = p & 1;
  }
  nz(v) { this.n = (v >> 7) & 1; this.z = v === 0 ? 1 : 0; return v; }

  push(v) { this.write(0x100 | this.sp, v & 0xFF); this.sp = (this.sp - 1) & 0xFF; }
  pop() { this.sp = (this.sp + 1) & 0xFF; return this.read(0x100 | this.sp); }

  interrupt(vector, brk) {
    this.push(this.pc >> 8); this.push(this.pc & 0xFF);
    this.push((this.getP() & ~0x10) | (brk ? 0x10 : 0));
    this.i = 1;
    this.pc = this.read(vector) | (this.read(vector + 1) << 8);
    this.cycles += 7;
  }

  // Execute one instruction, return cycles used.
  step() {
    if (this.nmiPending) { this.nmiPending = false; this.interrupt(0xFFFA, false); return 7; }
    if (this.irqLine && !this.i) { this.interrupt(0xFFFE, false); return 7; }
    if (this.trap && this.trap(this.pc)) { /* trap may redirect pc */ }

    const rd = this.read, wr = this.write;
    const start = this.cycles;
    const op = rd(this.pc); this.pc = (this.pc + 1) & 0xFFFF;
    let cyc = CYCLES[op];
    let addr = 0, t = 0, v = 0;

    // --- addressing helpers (inline for speed) ---
    const imm = () => { const a = this.pc; this.pc = (this.pc + 1) & 0xFFFF; return a; };
    const zp = () => { const a = rd(this.pc); this.pc = (this.pc + 1) & 0xFFFF; return a; };
    const zpx = () => (zp() + this.x) & 0xFF;
    const zpy = () => (zp() + this.y) & 0xFF;
    const abs = () => { const a = rd(this.pc) | (rd((this.pc + 1) & 0xFFFF) << 8); this.pc = (this.pc + 2) & 0xFFFF; return a; };
    const absx = (pen) => { const b = abs(); const a = (b + this.x) & 0xFFFF; if (pen && ((a ^ b) & 0xFF00)) cyc++; return a; };
    const absy = (pen) => { const b = abs(); const a = (b + this.y) & 0xFFFF; if (pen && ((a ^ b) & 0xFF00)) cyc++; return a; };
    const indx = () => { const p = (zp() + this.x) & 0xFF; return rd(p) | (rd((p + 1) & 0xFF) << 8); };
    const indy = (pen) => { const p = zp(); const b = rd(p) | (rd((p + 1) & 0xFF) << 8); const a = (b + this.y) & 0xFFFF; if (pen && ((a ^ b) & 0xFF00)) cyc++; return a; };

    const adc = (m) => {
      if (this.d) {
        let lo = (this.a & 0x0F) + (m & 0x0F) + this.c;
        let hi = (this.a >> 4) + (m >> 4);
        if (lo > 9) { lo += 6; hi++; }
        const bin = (this.a + m + this.c) & 0xFF;
        this.z = bin === 0 ? 1 : 0;
        this.n = (hi & 0x08) ? 1 : 0;
        this.v = ((~(this.a ^ m) & (this.a ^ (hi << 4))) & 0x80) ? 1 : 0;
        if (hi > 9) hi += 6;
        this.c = hi > 15 ? 1 : 0;
        this.a = ((hi << 4) | (lo & 0x0F)) & 0xFF;
      } else {
        const r = this.a + m + this.c;
        this.v = ((~(this.a ^ m) & (this.a ^ r)) & 0x80) ? 1 : 0;
        this.c = r > 0xFF ? 1 : 0;
        this.a = this.nz(r & 0xFF);
      }
    };
    const sbc = (m) => {
      if (this.d) {
        const bin = this.a - m - (1 - this.c);
        let lo = (this.a & 0x0F) - (m & 0x0F) - (1 - this.c);
        let hi = (this.a >> 4) - (m >> 4);
        if (lo < 0) { lo -= 6; hi--; }
        if (hi < 0) hi -= 6;
        this.v = (((this.a ^ m) & (this.a ^ bin)) & 0x80) ? 1 : 0;
        this.c = bin >= 0 ? 1 : 0;
        this.nz(bin & 0xFF);
        this.a = ((hi << 4) | (lo & 0x0F)) & 0xFF;
      } else {
        const r = this.a - m - (1 - this.c);
        this.v = (((this.a ^ m) & (this.a ^ r)) & 0x80) ? 1 : 0;
        this.c = r >= 0 ? 1 : 0;
        this.a = this.nz(r & 0xFF);
      }
    };
    const cmp = (r, m) => { const d = r - m; this.c = d >= 0 ? 1 : 0; this.nz(d & 0xFF); };
    const asl = (m) => { this.c = (m >> 7) & 1; return this.nz((m << 1) & 0xFF); };
    const lsr = (m) => { this.c = m & 1; return this.nz(m >> 1); };
    const rol = (m) => { const r = ((m << 1) | this.c) & 0xFF; this.c = (m >> 7) & 1; return this.nz(r); };
    const ror = (m) => { const r = (m >> 1) | (this.c << 7); this.c = m & 1; return this.nz(r); };
    const branch = (cond) => {
      const off = rd(this.pc); this.pc = (this.pc + 1) & 0xFFFF;
      if (cond) {
        const np = (this.pc + ((off ^ 0x80) - 0x80)) & 0xFFFF;
        cyc += ((np ^ this.pc) & 0xFF00) ? 2 : 1;
        this.pc = np;
      }
    };
    const rmw = (a, f) => { const m = rd(a); wr(a, m); const r = f(m); wr(a, r); return r; };

    switch (op) {
      // LDA
      case 0xA9: this.a = this.nz(rd(imm())); break;
      case 0xA5: this.a = this.nz(rd(zp())); break;
      case 0xB5: this.a = this.nz(rd(zpx())); break;
      case 0xAD: this.a = this.nz(rd(abs())); break;
      case 0xBD: this.a = this.nz(rd(absx(true))); break;
      case 0xB9: this.a = this.nz(rd(absy(true))); break;
      case 0xA1: this.a = this.nz(rd(indx())); break;
      case 0xB1: this.a = this.nz(rd(indy(true))); break;
      // LDX
      case 0xA2: this.x = this.nz(rd(imm())); break;
      case 0xA6: this.x = this.nz(rd(zp())); break;
      case 0xB6: this.x = this.nz(rd(zpy())); break;
      case 0xAE: this.x = this.nz(rd(abs())); break;
      case 0xBE: this.x = this.nz(rd(absy(true))); break;
      // LDY
      case 0xA0: this.y = this.nz(rd(imm())); break;
      case 0xA4: this.y = this.nz(rd(zp())); break;
      case 0xB4: this.y = this.nz(rd(zpx())); break;
      case 0xAC: this.y = this.nz(rd(abs())); break;
      case 0xBC: this.y = this.nz(rd(absx(true))); break;
      // STA
      case 0x85: wr(zp(), this.a); break;
      case 0x95: wr(zpx(), this.a); break;
      case 0x8D: wr(abs(), this.a); break;
      case 0x9D: wr(absx(false), this.a); break;
      case 0x99: wr(absy(false), this.a); break;
      case 0x81: wr(indx(), this.a); break;
      case 0x91: wr(indy(false), this.a); break;
      // STX / STY
      case 0x86: wr(zp(), this.x); break;
      case 0x96: wr(zpy(), this.x); break;
      case 0x8E: wr(abs(), this.x); break;
      case 0x84: wr(zp(), this.y); break;
      case 0x94: wr(zpx(), this.y); break;
      case 0x8C: wr(abs(), this.y); break;
      // transfers
      case 0xAA: this.x = this.nz(this.a); break;
      case 0xA8: this.y = this.nz(this.a); break;
      case 0x8A: this.a = this.nz(this.x); break;
      case 0x98: this.a = this.nz(this.y); break;
      case 0xBA: this.x = this.nz(this.sp); break;
      case 0x9A: this.sp = this.x; break;
      // stack
      case 0x48: this.push(this.a); break;
      case 0x68: this.a = this.nz(this.pop()); break;
      case 0x08: this.push(this.getP() | 0x10); break;
      case 0x28: this.setP(this.pop()); break;
      // ADC
      case 0x69: adc(rd(imm())); break;
      case 0x65: adc(rd(zp())); break;
      case 0x75: adc(rd(zpx())); break;
      case 0x6D: adc(rd(abs())); break;
      case 0x7D: adc(rd(absx(true))); break;
      case 0x79: adc(rd(absy(true))); break;
      case 0x61: adc(rd(indx())); break;
      case 0x71: adc(rd(indy(true))); break;
      // SBC
      case 0xE9: case 0xEB: sbc(rd(imm())); break;
      case 0xE5: sbc(rd(zp())); break;
      case 0xF5: sbc(rd(zpx())); break;
      case 0xED: sbc(rd(abs())); break;
      case 0xFD: sbc(rd(absx(true))); break;
      case 0xF9: sbc(rd(absy(true))); break;
      case 0xE1: sbc(rd(indx())); break;
      case 0xF1: sbc(rd(indy(true))); break;
      // AND
      case 0x29: this.a = this.nz(this.a & rd(imm())); break;
      case 0x25: this.a = this.nz(this.a & rd(zp())); break;
      case 0x35: this.a = this.nz(this.a & rd(zpx())); break;
      case 0x2D: this.a = this.nz(this.a & rd(abs())); break;
      case 0x3D: this.a = this.nz(this.a & rd(absx(true))); break;
      case 0x39: this.a = this.nz(this.a & rd(absy(true))); break;
      case 0x21: this.a = this.nz(this.a & rd(indx())); break;
      case 0x31: this.a = this.nz(this.a & rd(indy(true))); break;
      // ORA
      case 0x09: this.a = this.nz(this.a | rd(imm())); break;
      case 0x05: this.a = this.nz(this.a | rd(zp())); break;
      case 0x15: this.a = this.nz(this.a | rd(zpx())); break;
      case 0x0D: this.a = this.nz(this.a | rd(abs())); break;
      case 0x1D: this.a = this.nz(this.a | rd(absx(true))); break;
      case 0x19: this.a = this.nz(this.a | rd(absy(true))); break;
      case 0x01: this.a = this.nz(this.a | rd(indx())); break;
      case 0x11: this.a = this.nz(this.a | rd(indy(true))); break;
      // EOR
      case 0x49: this.a = this.nz(this.a ^ rd(imm())); break;
      case 0x45: this.a = this.nz(this.a ^ rd(zp())); break;
      case 0x55: this.a = this.nz(this.a ^ rd(zpx())); break;
      case 0x4D: this.a = this.nz(this.a ^ rd(abs())); break;
      case 0x5D: this.a = this.nz(this.a ^ rd(absx(true))); break;
      case 0x59: this.a = this.nz(this.a ^ rd(absy(true))); break;
      case 0x41: this.a = this.nz(this.a ^ rd(indx())); break;
      case 0x51: this.a = this.nz(this.a ^ rd(indy(true))); break;
      // CMP / CPX / CPY
      case 0xC9: cmp(this.a, rd(imm())); break;
      case 0xC5: cmp(this.a, rd(zp())); break;
      case 0xD5: cmp(this.a, rd(zpx())); break;
      case 0xCD: cmp(this.a, rd(abs())); break;
      case 0xDD: cmp(this.a, rd(absx(true))); break;
      case 0xD9: cmp(this.a, rd(absy(true))); break;
      case 0xC1: cmp(this.a, rd(indx())); break;
      case 0xD1: cmp(this.a, rd(indy(true))); break;
      case 0xE0: cmp(this.x, rd(imm())); break;
      case 0xE4: cmp(this.x, rd(zp())); break;
      case 0xEC: cmp(this.x, rd(abs())); break;
      case 0xC0: cmp(this.y, rd(imm())); break;
      case 0xC4: cmp(this.y, rd(zp())); break;
      case 0xCC: cmp(this.y, rd(abs())); break;
      // BIT
      case 0x24: v = rd(zp()); this.z = (this.a & v) ? 0 : 1; this.n = (v >> 7) & 1; this.v = (v >> 6) & 1; break;
      case 0x2C: v = rd(abs()); this.z = (this.a & v) ? 0 : 1; this.n = (v >> 7) & 1; this.v = (v >> 6) & 1; break;
      // INC / DEC memory
      case 0xE6: rmw(zp(), (m) => this.nz((m + 1) & 0xFF)); break;
      case 0xF6: rmw(zpx(), (m) => this.nz((m + 1) & 0xFF)); break;
      case 0xEE: rmw(abs(), (m) => this.nz((m + 1) & 0xFF)); break;
      case 0xFE: rmw(absx(false), (m) => this.nz((m + 1) & 0xFF)); break;
      case 0xC6: rmw(zp(), (m) => this.nz((m - 1) & 0xFF)); break;
      case 0xD6: rmw(zpx(), (m) => this.nz((m - 1) & 0xFF)); break;
      case 0xCE: rmw(abs(), (m) => this.nz((m - 1) & 0xFF)); break;
      case 0xDE: rmw(absx(false), (m) => this.nz((m - 1) & 0xFF)); break;
      case 0xE8: this.x = this.nz((this.x + 1) & 0xFF); break;
      case 0xC8: this.y = this.nz((this.y + 1) & 0xFF); break;
      case 0xCA: this.x = this.nz((this.x - 1) & 0xFF); break;
      case 0x88: this.y = this.nz((this.y - 1) & 0xFF); break;
      // shifts
      case 0x0A: this.a = asl(this.a); break;
      case 0x06: rmw(zp(), asl); break;
      case 0x16: rmw(zpx(), asl); break;
      case 0x0E: rmw(abs(), asl); break;
      case 0x1E: rmw(absx(false), asl); break;
      case 0x4A: this.a = lsr(this.a); break;
      case 0x46: rmw(zp(), lsr); break;
      case 0x56: rmw(zpx(), lsr); break;
      case 0x4E: rmw(abs(), lsr); break;
      case 0x5E: rmw(absx(false), lsr); break;
      case 0x2A: this.a = rol(this.a); break;
      case 0x26: rmw(zp(), rol); break;
      case 0x36: rmw(zpx(), rol); break;
      case 0x2E: rmw(abs(), rol); break;
      case 0x3E: rmw(absx(false), rol); break;
      case 0x6A: this.a = ror(this.a); break;
      case 0x66: rmw(zp(), ror); break;
      case 0x76: rmw(zpx(), ror); break;
      case 0x6E: rmw(abs(), ror); break;
      case 0x7E: rmw(absx(false), ror); break;
      // jumps
      case 0x4C: this.pc = abs(); break;
      case 0x6C: t = abs(); this.pc = rd(t) | (rd((t & 0xFF00) | ((t + 1) & 0xFF)) << 8); break;
      case 0x20: t = abs(); v = (this.pc - 1) & 0xFFFF; this.push(v >> 8); this.push(v & 0xFF); this.pc = t; break;
      case 0x60: t = this.pop(); t |= this.pop() << 8; this.pc = (t + 1) & 0xFFFF; break;
      case 0x40: this.setP(this.pop()); t = this.pop(); t |= this.pop() << 8; this.pc = t; break;
      case 0x00: this.pc = (this.pc + 1) & 0xFFFF; this.interrupt(0xFFFE, true); cyc = 0; break;
      // branches
      case 0x10: branch(!this.n); break;
      case 0x30: branch(this.n); break;
      case 0x50: branch(!this.v); break;
      case 0x70: branch(this.v); break;
      case 0x90: branch(!this.c); break;
      case 0xB0: branch(this.c); break;
      case 0xD0: branch(!this.z); break;
      case 0xF0: branch(this.z); break;
      // flags
      case 0x18: this.c = 0; break;
      case 0x38: this.c = 1; break;
      case 0x58: this.i = 0; break;
      case 0x78: this.i = 1; break;
      case 0xB8: this.v = 0; break;
      case 0xD8: this.d = 0; break;
      case 0xF8: this.d = 1; break;
      // NOPs (official + undocumented)
      case 0xEA: case 0x1A: case 0x3A: case 0x5A: case 0x7A: case 0xDA: case 0xFA: break;
      case 0x80: case 0x82: case 0x89: case 0xC2: case 0xE2: imm(); break;
      case 0x04: case 0x44: case 0x64: zp(); break;
      case 0x14: case 0x34: case 0x54: case 0x74: case 0xD4: case 0xF4: zpx(); break;
      case 0x0C: abs(); break;
      case 0x1C: case 0x3C: case 0x5C: case 0x7C: case 0xDC: case 0xFC: absx(true); break;
      // undocumented: LAX
      case 0xA7: this.a = this.x = this.nz(rd(zp())); break;
      case 0xB7: this.a = this.x = this.nz(rd(zpy())); break;
      case 0xAF: this.a = this.x = this.nz(rd(abs())); break;
      case 0xBF: this.a = this.x = this.nz(rd(absy(true))); break;
      case 0xA3: this.a = this.x = this.nz(rd(indx())); break;
      case 0xB3: this.a = this.x = this.nz(rd(indy(true))); break;
      // SAX
      case 0x87: wr(zp(), this.a & this.x); break;
      case 0x97: wr(zpy(), this.a & this.x); break;
      case 0x8F: wr(abs(), this.a & this.x); break;
      case 0x83: wr(indx(), this.a & this.x); break;
      // DCP
      case 0xC7: case 0xD7: case 0xCF: case 0xDF: case 0xDB: case 0xC3: case 0xD3:
        addr = undocAddr(op, zp, zpx, abs, absx, absy, indx, indy);
        cmp(this.a, rmw(addr, (m) => (m - 1) & 0xFF)); break;
      // ISC
      case 0xE7: case 0xF7: case 0xEF: case 0xFF: case 0xFB: case 0xE3: case 0xF3:
        addr = undocAddr(op, zp, zpx, abs, absx, absy, indx, indy);
        sbc(rmw(addr, (m) => (m + 1) & 0xFF)); break;
      // SLO
      case 0x07: case 0x17: case 0x0F: case 0x1F: case 0x1B: case 0x03: case 0x13:
        addr = undocAddr(op, zp, zpx, abs, absx, absy, indx, indy);
        this.a = this.nz(this.a | rmw(addr, asl)); break;
      // RLA
      case 0x27: case 0x37: case 0x2F: case 0x3F: case 0x3B: case 0x23: case 0x33:
        addr = undocAddr(op, zp, zpx, abs, absx, absy, indx, indy);
        this.a = this.nz(this.a & rmw(addr, rol)); break;
      // SRE
      case 0x47: case 0x57: case 0x4F: case 0x5F: case 0x5B: case 0x43: case 0x53:
        addr = undocAddr(op, zp, zpx, abs, absx, absy, indx, indy);
        this.a = this.nz(this.a ^ rmw(addr, lsr)); break;
      // RRA
      case 0x67: case 0x77: case 0x6F: case 0x7F: case 0x7B: case 0x63: case 0x73:
        addr = undocAddr(op, zp, zpx, abs, absx, absy, indx, indy);
        adc(rmw(addr, ror)); break;
      // ANC / ALR / ARR / AXS
      case 0x0B: case 0x2B: this.a = this.nz(this.a & rd(imm())); this.c = this.n; break;
      case 0x4B: this.a = lsr(this.a & rd(imm())); break;
      case 0x6B: this.a = ror(this.a & rd(imm())); this.c = (this.a >> 6) & 1; this.v = ((this.a >> 6) ^ (this.a >> 5)) & 1; break;
      case 0xCB: t = (this.a & this.x) - rd(imm()); this.c = t >= 0 ? 1 : 0; this.x = this.nz(t & 0xFF); break;
      default:
        // JAM / unsupported: behave as 1-byte NOP
        break;
    }
    this.cycles += cyc;
    return this.cycles - start;
  }
}

function undocAddr(op, zp, zpx, abs, absx, absy, indx, indy) {
  switch (op & 0x1F) {
    case 0x07: return zp();
    case 0x17: return zpx();
    case 0x0F: return abs();
    case 0x1F: return absx(false);
    case 0x1B: return absy(false);
    case 0x03: return indx();
    case 0x13: return indy(false);
  }
  return 0;
}

const CYCLES = new Uint8Array([
  7,6,2,8,3,3,5,5,3,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
  6,6,2,8,3,3,5,5,4,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
  6,6,2,8,3,3,5,5,3,2,2,2,3,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
  6,6,2,8,3,3,5,5,4,2,2,2,5,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
  2,6,2,6,3,3,3,3,2,2,2,2,4,4,4,4, 2,6,2,6,4,4,4,4,2,5,2,5,5,5,5,5,
  2,6,2,6,3,3,3,3,2,2,2,2,4,4,4,4, 2,5,2,5,4,4,4,4,2,4,2,4,4,4,4,4,
  2,6,2,8,3,3,5,5,2,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
  2,6,2,8,3,3,5,5,2,2,2,2,4,4,6,6, 2,5,2,8,4,4,6,6,2,4,2,7,4,4,7,7,
]);

if (typeof module !== 'undefined') module.exports = { CPU6502 };
