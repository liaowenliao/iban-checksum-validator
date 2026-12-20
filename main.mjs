// Fastest Bulk IBAN Checksum Validator in Node — make.fun bounty
// u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9 (program/v1).
//
// Contract (official brief): read one candidate IBAN per line from
// /input/<id>.in and write one verdict line per input line to
// /output/<id>.out: '<CC> VALID' or '<CC> INVALID', or 'XX INVALID' when the
// cleaned candidate has fewer than 2 leading ASCII letters. Cleaning strips
// spaces and uppercases first. A candidate is valid iff its cleaned length is
// 15..34, it matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and the ISO 13616 mod-97 of
// the rearranged string (first 4 chars moved to the end, letters A-Z expanded
// to 10-35) is 1. Exact output only; fastest total CPU time wins.
//
// Modes: if the input directory exists, every *.in file in it is processed to
// the output directory; otherwise the program reads stdin and writes stdout
// (the sponsor's public sample check uses this pipe mode).
// Optional argv overrides: [inputDir] [outputDir] (used by the tests).

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SPACE = 0x20;
const CR = 0x0d;
const LF = 0x0a;
const ZERO = 0x30; // '0'
const NINE = 0x39; // '9'
const A = 0x41; // 'A'
const Z = 0x5a; // 'Z'
const a = 0x61; // 'a'
const z = 0x7a; // 'z'

// Scratch for the cleaned byte codes of one line. A valid IBAN is at most 34
// chars, so codes past the 34th never need storing: the length counter alone
// decides those lines INVALID.
const scratch = new Uint8Array(34);

const X = 0x58; // 'X'
const VALID_WORD = [0x56, 0x41, 0x4c, 0x49, 0x44]; // 'VALID'
const INVALID_WORD = [0x49, 0x4e, 0x56, 0x41, 0x4c, 0x49, 0x44]; // 'INVALID'

// Append one verdict line at out[pos]: the two country-code bytes (or 'XX'),
// a space, the word and a newline. Returns the position past the newline.
function writeVerdict(out, pos, c0, c1, valid) {
  out[pos] = c0;
  out[pos + 1] = c1;
  out[pos + 2] = SPACE;
  const word = valid ? VALID_WORD : INVALID_WORD;
  for (let i = 0; i < word.length; i++) out[pos + 3 + i] = word[i];
  const end = pos + 3 + word.length;
  out[end] = LF;
  return end + 1;
}

// Validate one raw line (bytes without the trailing \n; a trailing \r counts
// as part of a CRLF terminator, not as candidate content) and append its
// verdict line to out at pos. Returns the position past the line written.
function validateLine(line, out, pos) {
  let end = line.length;
  if (end > 0 && line[end - 1] === CR) end--;

  // Clean: strip spaces, uppercase a-z. Count every cleaned char, store the
  // first 34 codes. The [A-Z0-9] pattern check for positions 4.. is fused
  // into this same pass: a bad char there only sets a flag, because the
  // earlier gates below still decide the line first.
  let n = 0;
  let bad = false;
  for (let i = 0; i < end; i++) {
    let c = line[i];
    if (c === SPACE) continue;
    if (c >= a && c <= z) c -= 32;
    if (n >= 4 && !((c >= ZERO && c <= NINE) || (c >= A && c <= Z))) bad = true;
    if (n < 34) scratch[n] = c;
    n++;
  }

  // Fewer than 2 leading ASCII letters -> 'XX INVALID'.
  if (n < 2 || scratch[0] < A || scratch[0] > Z || scratch[1] < A || scratch[1] > Z) {
    return writeVerdict(out, pos, X, X, false);
  }
  const c0 = scratch[0];
  const c1 = scratch[1];

  // Length gate: 15..34 cleaned chars.
  if (n < 15 || n > 34) return writeVerdict(out, pos, c0, c1, false);

  // Pattern: CC + 2 digits + at least one [A-Z0-9] (positions 4.. were
  // checked during cleaning above).
  if (scratch[2] < ZERO || scratch[2] > NINE || scratch[3] < ZERO || scratch[3] > NINE || bad) {
    return writeVerdict(out, pos, c0, c1, false);
  }

  // ISO 13616 mod-97 over the rearranged string (chars 4..n-1, then 0..3),
  // computed incrementally: a digit adds one decimal digit, a letter adds two
  // (A=10 .. Z=35), so rem = (rem * 100 + value) % 97 for letters. Two plain
  // loops replace the old per-char (k + 4) % n index arithmetic.
  let rem = 0;
  for (let k = 4; k < n; k++) {
    const c = scratch[k];
    if (c <= NINE) rem = (rem * 10 + (c - ZERO)) % 97;
    else rem = (rem * 100 + (c - 55)) % 97;
  }
  for (let k = 0; k < 4; k++) {
    const c = scratch[k];
    if (c <= NINE) rem = (rem * 10 + (c - ZERO)) % 97;
    else rem = (rem * 100 + (c - 55)) % 97;
  }
  return writeVerdict(out, pos, c0, c1, rem === 1);
}

// Process one whole input buffer; returns the output buffer (one verdict line
// per input line, each \n-terminated; an input ending in \n has no extra
// phantom line, and an empty input yields an empty output). Verdicts are
// written as bytes straight into one preallocated buffer — at most 11 bytes
// per line ('XX INVALID\n') — instead of one string per line plus a join.
function processBuffer(buf) {
  const n = buf.length;
  let lines = 1;
  for (let i = 0; i < n; i++) if (buf[i] === LF) lines++;
  const out = Buffer.allocUnsafe(lines * 11);
  let pos = 0;
  let start = 0;
  for (let i = 0; i < n; i++) {
    if (buf[i] === LF) {
      pos = validateLine(buf.subarray(start, i), out, pos);
      start = i + 1;
    }
  }
  if (start < n) pos = validateLine(buf.subarray(start, n), out, pos);
  return out.subarray(0, pos);
}

const inDir = process.argv[2] ?? "/input";
const outDir = process.argv[3] ?? "/output";

if (existsSync(inDir)) {
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(inDir)) {
    if (!name.endsWith(".in")) continue;
    const data = readFileSync(join(inDir, name));
    writeFileSync(join(outDir, name.slice(0, -3) + ".out"), processBuffer(data));
  }
} else {
  process.stdout.write(processBuffer(readFileSync(0)));
}
