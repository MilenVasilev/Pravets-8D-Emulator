// „Говор“ (говореща програма от Борислав Захариев, Правец 82) пренесена на Правец 8Д.
//
// The Правец 82 version plays speech through the 1-bit speaker: its data is a stream of
// delays between speaker clicks.  The 8Д has no such speaker, so the new player below
// uses the AY-3-8912 as one: tone and noise are switched off and the volume of channel A
// is flipped between 0 and 15 after every delay.  The sound data, the letter table and the
// words for digits and signs are taken unchanged from the original disk (disks/src/govor/).
//
//   node tools/make_govor.js            → software/govor.tap (BASIC menu + machine code)
//
// Memory: player $9800, sound data $9A00-$ABFF, letter table $AC00, words $ACA0,
// speed $AD7F (1-9), text $AD80 (codes ending with 0).
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const gowor = require(ROOT + '/disks/src/govor/extract.js')(ROOT + '/disks/src/govor/GOVOR.dsk');
const orig = (a) => gowor[a - 0x0801];

const CODE = 0x9800, SND = 0x9A00, LTAB = 0xAC00, WORDS = 0xACA0, SPEED = 0xAD7F, TEXT = 0xAD80;
const END = 0xAD7F;            // last byte saved (the text buffer is filled by BASIC)

// ---------------------------------------------------------------- a tiny 6502 assembler
const OPS = {
  imp: { PHP: 0x08, PLP: 0x28, SEI: 0x78, CLI: 0x58, RTS: 0x60, DEX: 0xCA, DEY: 0x88, TAX: 0xAA, TAY: 0xA8,
    TXA: 0x8A, TYA: 0x98, PHA: 0x48, PLA: 0x68, ASL: 0x0A, LSR: 0x4A, CLC: 0x18, SEC: 0x38, INX: 0xE8, INY: 0xC8 },
  imm: { LDA: 0xA9, LDX: 0xA2, LDY: 0xA0, CMP: 0xC9, AND: 0x29, EOR: 0x49, ADC: 0x69, SBC: 0xE9, CPX: 0xE0 },
  zp: { LDA: 0xA5, STA: 0x85, INC: 0xE6, LDY: 0xA4, LDX: 0xA6, DEC: 0xC6, CMP: 0xC5 },
  abs: { LDA: 0xAD, STA: 0x8D, LDX: 0xAE, LDY: 0xAC, STX: 0x8E, STY: 0x8C, INC: 0xEE, DEC: 0xCE, BIT: 0x2C,
    JSR: 0x20, JMP: 0x4C, CMP: 0xCD },
  absx: { LDA: 0xBD, STA: 0x9D }, absy: { LDA: 0xB9 }, indy: { LDA: 0xB1 },
  rel: { BEQ: 0xF0, BNE: 0xD0, BCC: 0x90, BCS: 0xB0, BMI: 0x30, BPL: 0x10 },
};
function assemble(src, org, syms) {
  const lines = src.split('\n').map((l) => l.replace(/;.*/, '').trim()).filter(Boolean);
  const val = (s) => {
    s = s.trim();
    const m = s.match(/^([<>]?)(.+?)([+-]\d+)?$/);
    let v = /^\$/.test(m[2]) ? parseInt(m[2].slice(1), 16) : /^\d+$/.test(m[2]) ? +m[2] : syms[m[2]];
    if (v === undefined) return undefined;
    v += m[3] ? +m[3] : 0;
    return m[1] === '<' ? v & 255 : m[1] === '>' ? v >> 8 : v;
  };
  let out;
  for (let pass = 0; pass < 3; pass++) {
    out = []; let pc = org;
    for (let l of lines) {
      const lab = l.match(/^(\w+):\s*(.*)$/);
      if (lab) { syms[lab[1]] = pc; l = lab[2]; if (!l) continue; }
      const [op, ...rest] = l.split(/\s+/); const arg = rest.join('');
      const emit = (...b) => { out.push(...b); pc += b.length; };
      const v16 = (s) => { const v = val(s); if (v === undefined && pass === 2) throw new Error('undefined: ' + s); return v === undefined ? 0x1000 : v; };
      if (op === '.BYTE') { for (const b of arg.split(',')) emit(v16(b) & 255); continue; }
      if (!arg && OPS.imp[op] !== undefined) emit(OPS.imp[op]);
      else if (arg === 'A') emit(OPS.imp[op]);
      else if (arg[0] === '#') { const v = v16(arg.slice(1)); emit(OPS.imm[op], v & 255); }
      else if (OPS.rel[op] !== undefined) { const d = v16(arg) - (pc + 2); if (pass === 2 && (d < -128 || d > 127)) throw new Error('branch too far: ' + l); emit(OPS.rel[op], d & 255); }
      else if (/^\(.+\),Y$/.test(arg)) emit(OPS.indy[op], v16(arg.slice(1, -3)));
      else if (/,X$/.test(arg)) { const v = v16(arg.slice(0, -2)); emit(OPS.absx[op], v & 255, v >> 8); }
      else if (/,Y$/.test(arg)) { const v = v16(arg.slice(0, -2)); emit(OPS.absy[op], v & 255, v >> 8); }
      else {
        const v = v16(arg);
        if (v < 256 && OPS.zp[op] !== undefined && op !== 'JSR' && op !== 'JMP') emit(OPS.zp[op], v);
        else { if (OPS.abs[op] === undefined) throw new Error('bad op: ' + l); emit(OPS.abs[op], v & 255, v >> 8); }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- the player
const VIA_ORA = 0x030F, VIA_PCR = 0x030C;
const syms = { SND, LTAB, WORDS, SPEED, TEXT, ORA: VIA_ORA, PCR: VIA_PCR, PTR: 0xF8, ZSAVE: 0xF8 };
const player = `
; CALL #9800 speaks the text at $AD80 (0-terminated) at speed PEEK($AD7F) 1..9
START:  PHP
        SEI                 ; the keyboard interrupt also talks to the AY: keep it out
        LDA $F8
        STA SAVE0
        LDA $F9
        STA SAVE1
        LDA #7              ; mixer: tone and noise off on all channels, port A output
        JSR LATCH
        LDA #$7F
        JSR WRITE
        LDA #8              ; leave register 8 (volume of A) selected
        JSR LATCH
        LDA #0
        STA LVL
        JSR WRITE
        LDA SPEED
        BEQ SPD5
        CMP #10
        BCC SPDOK
SPD5:   LDA #5
SPDOK:  CLC
        ADC #3              ; like the original: digit 1..9 -> loop count 4..12
        STA DEFSPD
        STA SPDOP
        LDA #0
        STA TIDX
NEXTCH: LDX TIDX
        LDA TEXT,X
        BEQ DONE
        INC TIDX
        JSR CHAR
        JMP NEXTCH
DONE:   LDA #0
        JSR WRITE
        LDA SAVE0
        STA $F8
        LDA SAVE1
        STA $F9
        PLP
        RTS

LATCH:  STA ORA
        LDA #$FF
        STA PCR
        LDA #$DD
        STA PCR
        RTS
WRITE:  STA ORA
        LDA #$FD
        STA PCR
        LDA #$DD
        STA PCR
        RTS

; one character of the text (Правец 8Д code)
CHAR:   CMP #$20
        BNE NOTSP
        JMP PAUSE
NOTSP:        CMP #$2F            ; / raises the pitch of the next letter
        BNE NOTSL
        LDA SPDOP
        CMP #2
        BCC RET1
        DEC SPDOP
RET1:   RTS
NOTSL:  CMP #$3A            ; : lowers it
        BNE NOTCO
        INC SPDOP
        RTS
NOTCO:  CMP #$3D            ; = is said with the word for /
        BNE NOTEQ
        LDA #$2F
        JMP WORD
NOTEQ:  CMP #$2A
        BCC RET1
        CMP #$3A
        BCC WORD            ; * + , - . 0-9 are spelled out
        CMP #$7B            ; 8Д codes of Ш Э Щ Ч -> the codes of the Правец 82 table
        BNE C1
        LDA #$5B
C1:     CMP #$7C
        BNE C2
        LDA #$65
C2:     CMP #$7D
        BNE C3
        LDA #$5D
C3:     CMP #$7E
        BNE PCODE
        LDA #$5E
; a Правец 82 code: space or a letter
PCODE:  CMP #$20
        BNE NOTSP2
        JMP PAUSE
NOTSP2:        CMP #$5B
        BCC RET1
        CMP #$7B
        BCS RET1
        CMP #$5C
        BEQ RET1
        SEC
        SBC #$5B
        ASL A
        ASL A
        TAX
        LDA LTAB,X
        STA $F8
        LDA LTAB+1,X
        STA $F9
        LDA LTAB+2,X
        STA ENDL
        LDA LTAB+3,X
        STA ENDH
        JSR SEG
        LDA DEFSPD          ; the pitch change lasts one letter
        STA SPDOP
        RTS

WORD:   SEC
        SBC #$2A
        ASL A
        ASL A
        ASL A
        STA WIDX
WLOOP:  LDX WIDX
        LDA WORDS,X
        BEQ RET1
        INC WIDX
        JSR PCODE
        JMP WLOOP

; a word gap: 22 x 256 silent delay units (~0.26 s at the default speed)
PAUSE:  LDA #22
        STA PCNT
PLOOP:  LDY #0
        JSR DELAY
        DEC PCNT
        BNE PLOOP
        RTS

; play the segment ($F8) .. ENDL/ENDH
SEG:    LDA #0
        STA NIB
        LDY #0
        LDA ($F8),Y
        CMP #$FF
        BNE BYTEM
        LDA #$80            ; nibble mode
        STA NIB
        JSR INCP
BYTEM:  LDY #0
        LDA ($F8),Y
        STA REP
        JSR INCP
        LDA $F8
        STA BODYL
        LDA $F9
        STA BODYH
BODY:   LDA $F8
        CMP ENDL
        BNE GO
        LDA $F9
        CMP ENDH
        BEQ SEGEND
GO:     LDY #0
        LDA ($F8),Y
        BNE NZ
        JSR DELAY           ; 0: 256 units of silence
        JMP NEXT
NZ:     STA VAL
        BIT NIB
        BMI NIBM
        JSR TOG
        LDY VAL
        JSR DELAY
        JMP NEXT
NIBM:   LSR A
        LSR A
        LSR A
        LSR A
        BEQ HIZ
        TAY
        JSR TOG
        JSR DELAY
        JMP LOW
HIZ:    LDY #0
        JSR DELAY
LOW:    LDA VAL
        AND #$0F
        BEQ NEXT
        TAY
        JSR TOG
        JSR DELAY
NEXT:   JSR INCP
        JMP BODY
SEGEND: DEC REP
        BEQ RET2
        LDA BODYL
        STA $F8
        LDA BODYH
        STA $F9
        JMP BODY
RET2:   RTS

INCP:   INC $F8
        BNE RET3
        INC $F9
RET3:   RTS

; flip the "speaker": volume of channel A 0 <-> 15 (register 8 is selected)
TOG:    LDA LVL
        EOR #$0F
        STA LVL
        STA ORA
        LDA #$FD
        STA PCR
        LDA #$DD
        STA PCR
        RTS

; Y delay units (0 = 256), each 5*speed+6 cycles as in the original
DELAY:
DL:     .BYTE $A2
SPDOP:  .BYTE 8             ; LDX #speed (changed by the program)
DX:     DEX
        BNE DX
        DEY
        BNE DL
        RTS

LVL:    .BYTE 0
DEFSPD: .BYTE 8
TIDX:   .BYTE 0
WIDX:   .BYTE 0
PCNT:   .BYTE 0
NIB:    .BYTE 0
REP:    .BYTE 0
VAL:    .BYTE 0
ENDL:   .BYTE 0
ENDH:   .BYTE 0
BODYL:  .BYTE 0
BODYH:  .BYTE 0
SAVE0:  .BYTE 0
SAVE1:  .BYTE 0
`;
const code = assemble(player, CODE, syms);
if (CODE + code.length > SND) throw new Error('player too long: ' + code.length);

// ---------------------------------------------------------------- memory image $9800..END
const mem = new Uint8Array(END - CODE + 1);
mem.set(code, 0);
for (let a = 0x0C00; a < 0x1E00; a++) mem[SND - CODE + a - 0x0C00] = orig(a);
for (let c = 0x5B; c <= 0x7F; c++) {                       // letter table, moved with the data
  const o = 0x0B70 + (c - 0x5B) * 4;
  for (const k of [0, 2]) {
    let v = orig(o + k) | orig(o + k + 1) << 8;
    if (v >= 0x0C00 && v <= 0x1E00) v += SND - 0x0C00;
    mem[LTAB - CODE + (c - 0x5B) * 4 + k] = v & 255; mem[LTAB - CODE + (c - 0x5B) * 4 + k + 1] = v >> 8;
  }
}
for (let i = 0; i < 128; i++) mem[WORDS - CODE + i] = orig(0x0AF0 + i);
mem[SPEED - CODE] = 5;

// ---------------------------------------------------------------- the BASIC program, typed in
const BASIC = [
  '10 CLOAD""',
  '20 PAPER0:INK2:CLS:S=5:C=1:P=0:B=0:Q$=CHR$(34)',
  '25 A$="ГОВОРЕЩА ПРОГРАМА ОТ БОРИСЛАВ ЗАХАРИЕВ ПРИЯТНА РАБОТА!"',
  '30 SP$="":FOR I=1 TO 34:SP$=SP$+" ":NEXT:L$="":FOR I=1 TO 36:L$=L$+"-":NEXT',
  '40 DIM E$(4),X(4),Y(4):FOR I=1 TO 4:READ E$(I),X(I),Y(I):NEXT',
  '45 DATA "ЗДРАВЕЙ СВЯТ",9,15,"2 + 2 = 4",26,15,"/РА:БО/ТА",9,16,"*",23,16',
  '50 GOSUB 2000:GOSUB 3000:GOSUB 3500:GOSUB 3700:GOSUB 3800:GOSUB 3900',
  '100 GOSUB 500:IF K=13 THEN GOSUB 1000:GOTO 100',
  '110 IF K=8 AND S>1 THEN S=S-1:GOSUB 3500',
  '120 IF K=9 AND S<9 THEN S=S+1:GOSUB 3500',
  '130 IF K=10 THEN P=P+1+4*(P=4):A$=E$(P):GOSUB 3700:GOSUB 3000',
  '140 IF K=11 THEN P=P-1-4*(P<2):A$=E$(P):GOSUB 3700:GOSUB 3000',
  '150 IF P>0 AND (K=127 OR K>31 AND K<127) THEN P=0:GOSUB 3700',
  '160 IF K=127 AND A$<>"" THEN A$=LEFT$(A$,LEN(A$)-1):GOSUB 3000',
  '170 IF K>31 AND K<127 AND LEN(A$)<101 THEN A$=A$+K$:GOSUB 3000',
  '180 GOTO 100',
  '500 GET K$:K=ASC(K$):IF K=20 THEN C=1-C:GOSUB 3800:GOTO 500',
  '510 IF C AND K>63 AND K<95 THEN K=K+32:K$=CHR$(K)',
  '520 RETURN',
  '1000 B=1:GOSUB 3900:L=LEN(A$)',
  '1005 FOR I=1 TO L:POKE#AD7F+I,ASC(MID$(A$,I,1)):NEXT',
  '1010 POKE#AD80+L,0:POKE#AD7F,S:CALL#9800:B=0:GOSUB 3900:RETURN',
  '2000 PLOT 2,0,"]&"+Q$+"ГОВОРЕЩА ПРОГРАМА"+Q$:POKE#BB80+63,160',
  '2010 PLOT 2,2,"ГОВОРЕЩА ПРОГРАМА ОТ БОРИСЛАВ ЗАХАРИЕВ"',
  '2020 PLOT 2,3,"- БЪЛГАРСКИ СИНТЕЗ НА РЕЧ ЗА ПРАВЕЦ 82"',
  '2030 PLOT 2,4,"СЪС ЗВУЦИТЕ ОТ ОРИГИНАЛНАТА ДИСКЕТА."',
  '2040 PLOT 2,6,"+"+L$+"+":PLOT 2,13,"+"+L$+"+"',
  '2050 FOR I=7 TO 12:PLOT 2,I,"!":PLOT 39,I,"!":NEXT',
  '2060 PLOT 4,7,"&"+Q$+"ТЕКСТ"+Q$',
  '2070 PLOT 4,12,"1 = БЪРЗО/ВИСОКО  9 = БАВНО/НИСКО"',
  '2080 PLOT 2,15,"ПРОБА:":PLOT 2,18,"&I ИНФОРМАЦИЯ"',
  '2090 PLOT 2,19,"А-Я      ОРИГИНАЛНИТЕ ЗВУЦИ ОТ 80-ТЕ"',
  '2100 PLOT 2,20,"ИНТЕРВАЛ ПАУЗА МЕЖДУ ДУМИ; , - ДВОЙНА"',
  '2110 PLOT 2,21,"0-9      НУЛА, ЕДНО, ДВЕ ... ДЕВЕТ"',
  '2120 PLOT 2,22,"+-=.*    ПЛЮС МИНУС РАВНО ТОЧКА ХАХАХА"',
  '2130 PLOT 2,23,"/ :      ИНТОНАЦИЯ НА СЛЕДВАЩАТА БУКВА"',
  '2140 PLOT 2,24,"ДРУГО    ИГНОРИРА СЕ"',
  '2150 PLOT 2,25,"RETURN ГОВОРИ, СТРЕЛКИ <- -> СКОРОСТ,"',
  '2160 PLOT 2,26,"ГОРЕ/ДОЛУ ПРОБА, МК КИРИЛИЦА/ЛАТИНИЦА":RETURN',
  '3000 FOR I=0 TO 2:T$=MID$(A$,I*34+1,34)',
  '3005 PLOT 4,8+I,T$+LEFT$(SP$,34-LEN(T$)):NEXT',
  '3010 N=INT(LEN(A$)/34):POKE#BB80+40*(9+N)+4+LEN(A$)-34*N,160:RETURN',
  '3500 B$=LEFT$("========",S-1)+"#"+LEFT$("--------",9-S)',
  '3510 PLOT 4,11,"&"+CHR$(48+S)+" СКОРОСТ ["+B$+"]":RETURN',
  '3700 FOR J=1 TO 4:X=X(J):Y=Y(J):T$=E$(J):F=(J=P):GOSUB 4000:NEXT:RETURN',
  '3800 M$=MID$("ЛАТ!КИР!",C*4+1,4)',
  '3810 FOR I=1 TO 4:POKE#BBA3+I,ASC(MID$(M$,I,1)):NEXT:RETURN',
  '3900 X=29:Y=11:T$="ГОВОРИ":F=1-B:GOSUB 4000:RETURN',
  '4000 R=#BB80+40*(Y+1)+X:N=LEN(T$):IF F=0 THEN PLOT X,Y," ["+T$+"] ":RETURN',
  '4010 POKE R,18:POKE R+1,0:PLOT X+2,Y,T$:POKE R+N+2,16:POKE R+N+3,2:RETURN',
];

global.CPU6502 = require(ROOT + '/js/cpu6502.js').CPU6502;
global.PravetzDiskController = require(ROOT + '/js/disk.js').PravetzDiskController;
const { Pravetz8D } = require(ROOT + '/js/machine.js');
const m = new Pravetz8D(fs.readFileSync(ROOT + '/roms/pravetzt.rom'), fs.readFileSync(ROOT + '/roms/8dos.rom'));
m.reset(true);
const cm = m.buildCharMap();
const CY = 'ЮАБЦДЕФГХИЙКЛМНОПЯРСТУЖВЬЪЗШЭЩЧ';
const frames = (n) => { for (let i = 0; i < n; i++) m.runFrame(); };
const press = (r, c, s) => {
  if (s) { m.setKey(4, 4, true); frames(2); }
  m.setKey(r, c, true); frames(3); m.setKey(r, c, false);
  if (s) { frames(2); m.setKey(4, 4, false); }
  frames(3);
};
const latin = () => (m.ram[0x020C] & 0x80) !== 0;
const EXTRA = { 'Ш': '{', 'Щ': '}', 'Ч': '~', 'Э': '|', 'Ю': '`' };   // their codes are the Latin { } ~ | `
function type(text) {
  for (let ch of text) {
    if (EXTRA[ch]) ch = EXTRA[ch];
    if (ch === '\n') { press(7, 5); frames(10); continue; }
    const ci = CY.indexOf(ch);
    if (ci >= 0) {
      if (latin()) press(3, 5);
      const k = cm.get(String.fromCharCode(0x40 + ci));
      press(k[0], k[1], false); continue;
    }
    if (!latin()) press(3, 5);
    const k = cm.get(ch);
    if (!k) throw new Error('no key for ' + JSON.stringify(ch));
    press(k[0], k[1], k[2]);
  }
}
// read the program back by detokenizing is not needed: compare LIST output instead
const row = (r, c0 = 2) => { let l = ''; for (let c = c0; c < 40; c++) { const b = m.ram[0xBB80 + r * 40 + c] & 0x7f; l += b < 32 ? ' ' : (b >= 0x60 && b < 0x7f ? CY[b - 0x60] : String.fromCharCode(b)); } return l; };
function listed(num) {
  type('CLS\nLIST ' + num + '\n');
  const rows = [];
  for (let r = 1; r < 28; r++) { const l = row(r); if (l.trim()) rows.push(l); }
  let i = rows.map((l) => l.trim().startsWith('LIST ')).lastIndexOf(true), text = '';
  while (++i < rows.length && !/^ГОТОВ/.test(rows[i].trim())) text += rows[i];
  return text.replace(/\s+/g, '');
}
frames(180);
for (const line of BASIC) {
  const want = line.replace(/\s+/g, '');
  let ok = false;
  for (let a = 0; a < 4 && !ok; a++) { type(line + '\n'); const got = listed(line.split(' ')[0]); ok = got.startsWith(want); if (!ok) console.error('retry', JSON.stringify(got)); }
  if (!ok) throw new Error('could not type: ' + JSON.stringify([want, listed(line.split(' ')[0])]));
}
const start = m.ram[0x9A] | m.ram[0x9B] << 8, end = m.ram[0x9C] | m.ram[0x9D] << 8;
if (start !== 0x0501) throw new Error('unexpected BASIC start ' + start.toString(16));
const prog = Uint8Array.from([...m.ram.slice(start, end), 0]);   // like CSAVE: the header end is one past the program

// ---------------------------------------------------------------- the tape
function block(name, startA, data, basic, autorun) {
  const e = startA + data.length - 1;
  return [0x16, 0x16, 0x16, 0x24, 0, 0, basic ? 0 : 0x80, autorun ? 0xC7 : 0, e >> 8, e & 255, startA >> 8, startA & 255, 0,
    ...Buffer.from(name), 0, ...data];
}
const tap = Uint8Array.from([...block('GOVOR', 0x0501, prog, true, true), ...block('GOVORKOD', CODE, mem, false, false)]);
fs.writeFileSync(ROOT + '/software/govor.tap', tap);
console.log('player', code.length, 'bytes; BASIC', prog.length, 'bytes; software/govor.tap', tap.length, 'bytes');
