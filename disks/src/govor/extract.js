// Reads the file "gowor" (Applesoft, loaded at $0801) from the Apple DOS 3.3 image GOVOR.dsk.
'use strict';
const fs = require('fs');
module.exports = function gowor(dskPath) {
  const d = fs.readFileSync(dskPath), sec = (t, s) => d.subarray((t * 16 + s) * 256, (t * 16 + s + 1) * 256);
  let [t, s] = [sec(17, 0)[1], sec(17, 0)[2]];
  while (t) {
    const c = sec(t, s);
    for (let e = 0x0B; e < 0x100; e += 35) {
      const name = String.fromCharCode(...c.subarray(e + 3, e + 33).map((b) => b & 0x7F)).trim();
      if (name !== 'gowor') continue;
      let [ft, fs_] = [c[e], c[e + 1]], out = [];
      while (ft) {
        const l = sec(ft, fs_);
        for (let i = 0x0C; i < 0x100; i += 2) if (l[i] || l[i + 1]) out.push(...sec(l[i], l[i + 1]));
        [ft, fs_] = [l[1], l[2]];
      }
      const len = out[0] | out[1] << 8;            // Applesoft file: 2-byte length, then the program
      return Uint8Array.from(out.slice(2, 2 + len)); // memory image from $0801
    }
    [t, s] = [c[1], c[2]];
  }
  throw new Error('gowor not found');
};
