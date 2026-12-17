import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Fastest Bulk IBAN Checksum Validator.
// Per input line: strip spaces, upper-case a-z. If the first two remaining
// characters are not both A-Z the answer is "XX INVALID". Otherwise CC is
// those letters and the line is VALID iff its length is 15..34, it matches
// /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and the rearranged number (body, then the
// first four characters, letters as 10..35) is 1 mod 97.
//
// Design (winner of an 8-mechanism timing tournament, alternating order,
// on the practice example plus synthetic suites mimicking the hidden kinds):
// - One pass over the raw bytes in three phases (two letters, two check
//   digits, body), so the body loop carries no position-class branches.
// - The head's digit string is always 6 digits, so with body accumulated
//   mod 97 the rearranged value is (body * 10^6 + head) mod 97 and
//   10^6 mod 97 = 27. No line is ever stored or rearranged.
// - Deferred reduction: acc is reduced only when it passes 2e7. Before an
//   update acc <= 2e7, so acc * 100 + 35 <= 2,000,000,035 < 2^31 and every
//   intermediate stays an exact small integer.
// - A line whose answer is already decided (bad leading characters, a
//   letter among the check digits, a non-alphanumeric body character, or a
//   35th character) is skipped by a plain byte scan to the next LF.
// - Bytes above 'z' shifted down by 32 stay outside A-Z and 0-9, so
//   non-ASCII bytes and punctuation after 'z' need no special case.
// - Output goes into one preallocated buffer, grown only if a test of
//   mostly empty lines ever outgrows twice the input size.

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const file = readdirSync(inDir)[0];
const buf = readFileSync(inDir + '/' + file);
const len = buf.length;
let out = Buffer.allocUnsafe(len * 2 + 64);
let o = 0;
let i = 0;
while (i < len) {
  let c0 = 88, c1 = 88, head = 0, acc = 0, pos = 0, ok = 1;
  // Phase 1: the two leading letters.
  while (pos < 2) {
    if (i >= len) { ok = 0; pos = -1; break; }
    let b = buf[i++];
    if (b === 10) { ok = 0; pos = -1; break; }
    if (b === 32) continue;
    if (b > 96) b -= 32;
    if (b < 65 || b > 90) { c0 = 88; c1 = 88; ok = 0; pos = -2; break; }
    if (pos === 0) c0 = b; else c1 = b;
    head = head * 100 + (b - 55);
    pos++;
  }
  if (pos === -2) {
    while (i < len && buf[i] !== 10) i++;
    if (i < len) i++;
  } else if (pos === 2) {
    // Phase 2: the two check digits.
    let cd = 0;
    while (cd < 2) {
      if (i >= len) { ok = 0; cd = -1; break; }
      const b = buf[i++];
      if (b === 10) { ok = 0; cd = -1; break; }
      if (b === 32) continue;
      if (b < 48 || b > 57) { ok = 0; cd = -2; break; }
      head = head * 10 + (b - 48);
      cd++; pos++;
    }
    if (cd === -2) {
      while (i < len && buf[i] !== 10) i++;
      if (i < len) i++;
    } else if (cd === 2) {
      // Phase 3: the body, positions 4..33.
      for (;;) {
        if (i >= len) break;
        let b = buf[i++];
        if (b === 10) break;
        if (b === 32) continue;
        if (b > 96) b -= 32;
        let v;
        if (b >= 65 && b <= 90) v = b - 55;
        else if (b >= 48 && b <= 57) v = b - 48;
        else v = -1;
        if (v < 0 || pos === 34) {
          ok = 0;
          while (i < len && buf[i] !== 10) i++;
          if (i < len) i++;
          break;
        }
        acc = v > 9 ? acc * 100 + v : acc * 10 + v;
        if (acc > 20000000) acc %= 97;
        pos++;
      }
    }
  }
  if (o + 11 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2 + 64);
    out.copy(bigger, 0, 0, o);
    out = bigger;
  }
  out[o++] = pos >= 2 ? c0 : 88;
  out[o++] = pos >= 2 ? c1 : 88;
  out[o++] = 32;
  if (ok && pos >= 15 && ((acc % 97) * 27 + head) % 97 === 1) {
    out[o++] = 86; out[o++] = 65; out[o++] = 76; out[o++] = 73; out[o++] = 68;
  } else {
    out[o++] = 73; out[o++] = 78; out[o++] = 86; out[o++] = 65;
    out[o++] = 76; out[o++] = 73; out[o++] = 68;
  }
  out[o++] = 10;
  if (i >= len) break;
}
writeFileSync(outDir + '/' + file.replace(/\.in$/, '.out'), out.subarray(0, o));
