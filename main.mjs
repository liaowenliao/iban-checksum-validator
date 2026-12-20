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

// Validate one raw line (bytes without the trailing \n; a trailing \r counts
// as part of a CRLF terminator, not as candidate content).
// Returns the verdict line, without a trailing newline.
function validateLine(line) {
  let end = line.length;
  if (end > 0 && line[end - 1] === CR) end--;

  // Clean: strip spaces, uppercase a-z. Count every cleaned char, store the
  // first 34 codes.
  let n = 0;
  for (let i = 0; i < end; i++) {
    let c = line[i];
    if (c === SPACE) continue;
    if (c >= a && c <= z) c -= 32;
    if (n < 34) scratch[n] = c;
    n++;
  }

  // Fewer than 2 leading ASCII letters -> 'XX INVALID'.
  if (n < 2 || scratch[0] < A || scratch[0] > Z || scratch[1] < A || scratch[1] > Z) {
    return "XX INVALID";
  }
  const cc = String.fromCharCode(scratch[0], scratch[1]);

  // Length gate: 15..34 cleaned chars.
  if (n < 15 || n > 34) return cc + " INVALID";

  // Pattern: CC + 2 digits + at least one [A-Z0-9].
  if (scratch[2] < ZERO || scratch[2] > NINE || scratch[3] < ZERO || scratch[3] > NINE) {
    return cc + " INVALID";
  }
  for (let i = 4; i < n; i++) {
    const c = scratch[i];
    if (!((c >= ZERO && c <= NINE) || (c >= A && c <= Z))) return cc + " INVALID";
  }

  // ISO 13616 mod-97 over the rearranged string (chars 4..n-1, then 0..3),
  // computed incrementally: a digit adds one decimal digit, a letter adds two
  // (A=10 .. Z=35), so rem = (rem * 100 + value) % 97 for letters.
  let rem = 0;
  for (let k = 0; k < n; k++) {
    const c = scratch[(k + 4) % n];
    if (c <= NINE) rem = (rem * 10 + (c - ZERO)) % 97;
    else rem = (rem * 100 + (c - 55)) % 97;
  }
  return rem === 1 ? cc + " VALID" : cc + " INVALID";
}

// Process one whole input buffer; returns the output buffer (one verdict line
// per input line, each \n-terminated; an input ending in \n has no extra
// phantom line, and an empty input yields an empty output).
function processBuffer(buf) {
  const out = [];
  let start = 0;
  const n = buf.length;
  for (let i = 0; i < n; i++) {
    if (buf[i] === LF) {
      out.push(validateLine(buf.subarray(start, i)));
      start = i + 1;
    }
  }
  if (start < n) out.push(validateLine(buf.subarray(start, n)));
  return Buffer.from(out.length ? out.join("\n") + "\n" : "", "utf8");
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
