// Self-tests for the Bulk IBAN Checksum Validator entry.
// Run: node test_iban.mjs   (exits non-zero on any failure)
//
// Coverage:
//  1. The sponsor's public sample, run in pipe mode exactly as the brief says.
//  2. Known ISO 13616 example IBANs (valid) and mutations (invalid).
//  3. An independent BigInt-based reference implementation cross-checked
//     against the entry on thousands of generated lines (file mode).
//  4. File-mode edge cases: no trailing newline, empty lines, empty file,
//     several .in files at once, CRLF lines, non-.in files ignored.
//  5. main.ts (the grader entrypoint) executes and matches main.mjs.
//  6. A bulk performance run (300k lines) with spot verification.

import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const MJS = join(here, "main.mjs");
const TS = join(here, "main.ts");
let failures = 0;
function check(name, cond, extra = "") {
  if (cond) console.log("ok   -", name);
  else { failures++; console.log("FAIL -", name, extra); }
}
function runPipe(entry, input) {
  return execFileSync("node", [entry], { input, encoding: "utf8" });
}
function runFiles(entry, files) {
  const root = mkdtempSync(join(tmpdir(), "iban-test-"));
  const inD = join(root, "input"), outD = join(root, "output");
  mkdirSync(inD);
  for (const [name, content] of Object.entries(files)) writeFileSync(join(inD, name), content);
  execFileSync("node", [entry, inD, outD]);
  const out = {};
  for (const name of Object.keys(files)) {
    if (name.endsWith(".in")) out[name.slice(0, -3) + ".out"] = readFileSync(join(outD, name.slice(0, -3) + ".out"), "utf8");
  }
  rmSync(root, { recursive: true, force: true });
  return out;
}

// ---- Independent reference (string + BigInt, straight from the brief) ----
function refVerdict(rawLine) {
  const s = rawLine.replace(/ /g, "").toUpperCase();
  if (!/^[A-Z]{2}/.test(s)) return "XX INVALID";
  const cc = s.slice(0, 2);
  let ok = s.length >= 15 && s.length <= 34 && /^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s);
  if (ok) {
    const rearr = s.slice(4) + s.slice(0, 4);
    let digits = "";
    for (const ch of rearr) digits += ch >= "A" && ch <= "Z" ? String(ch.charCodeAt(0) - 55) : ch;
    ok = BigInt(digits) % 97n === 1n;
  }
  return cc + (ok ? " VALID" : " INVALID");
}
function refProcess(text) {
  if (text === "") return "";
  const lines = text.split("\n");
  if (text.endsWith("\n")) lines.pop();
  return lines.map((l) => refVerdict(l.endsWith("\r") ? l.slice(0, -1) : l)).join("\n") + "\n";
}

// ---- 1. Official public sample (pipe mode) ----
const sampleIn = "GB82 WEST 1234 5698 7654 32\nDE89 3704 0044 0532 0130 01\n12345\n";
const sampleExpected = "GB VALID\nDE INVALID\nXX INVALID\n";
check("official sample (pipe, main.mjs)", runPipe(MJS, sampleIn) === sampleExpected);

// ---- 2. Known examples ----
const known = [
  ["GB29NWBK60161331926819", "GB VALID"],
  ["DE89370400440532013000", "DE VALID"],
  ["FR1420041010050500013M02606", "FR VALID"],
  ["IT60X0542811101000000123456", "IT VALID"],
  ["ES9121000418450200051332", "ES VALID"],
  ["NL91ABNA0417164300", "NL VALID"],
  ["CH9300762011623852957", "CH VALID"],
  ["BE68539007547034", "BE VALID"],
  ["GB82WEST12345698765432", "GB VALID"],
  ["gb82 west 1234 5698 7654 32", "GB VALID"], // lowercase + spaces cleaned
  ["DE89370400440532013001", "DE INVALID"], // check digits off by one
  ["GB29NWBK60161331926818", "GB INVALID"], // last digit flipped
  ["GB82WEST123", "GB INVALID"], // too short (<15)
  ["DE893704004405320130001234567890123", "DE INVALID"], // too long (>34)
  ["12345", "XX INVALID"],
  ["G123456789012345678", "XX INVALID"], // second char not a letter
  ["", "XX INVALID"], // empty line
  ["   ", "XX INVALID"], // spaces only
  ["DE89 3704 0044 0532 0130 01", "DE INVALID"], // sponsor sample line 2
];
const knownIn = known.map((k) => k[0]).join("\n") + "\n";
const knownExpected = known.map((k) => k[1]).join("\n") + "\n";
const knownGot = runPipe(MJS, knownIn);
check("known examples", knownGot === knownExpected, "\n got: " + JSON.stringify(knownGot) + "\n exp: " + JSON.stringify(knownExpected));
// The reference must agree with the hand-written expectations too.
check("reference agrees with known examples", known.map((k) => refVerdict(k[0])).join("\n") + "\n" === knownExpected);

// ---- 3. Property test vs reference (file mode, whole files) ----
let seed = 20261220;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x80000000; }
function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
const CCS = ["DE", "GB", "FR", "IT", "ES", "NL", "CH", "BE", "AT", "PL", "XX", "A1", "1A", ""];
function randomCandidate() {
  const kind = rnd();
  const cc = pick(CCS);
  if (kind < 0.35) {
    // Build a structurally plausible IBAN, then fix its check digits with
    // the reference so roughly half the batch is genuinely valid.
    const len = 15 + Math.floor(rnd() * 20);
    let bban = "";
    while (bban.length < len - 4) bban += pick("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split(""));
    let cd = "00";
    for (let d = 0; d < 100; d++) {
      const cand = cc + String(d).padStart(2, "0") + bban;
      if (/^[A-Z]{2}$/.test(cc) && refVerdict(cand).endsWith("VALID")) { cd = String(d).padStart(2, "0"); break; }
    }
    let s = cc + cd + bban;
    if (rnd() < 0.3) { // mutate one char
      const i = Math.floor(rnd() * s.length);
      s = s.slice(0, i) + pick("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789".split("")) + s.slice(i + 1);
    }
    if (rnd() < 0.4) s = s.toLowerCase();
    if (rnd() < 0.4) { // sprinkle spaces
      let t = "";
      for (const ch of s) { t += ch; if (rnd() < 0.2) t += " "; }
      s = t;
    }
    return s;
  }
  if (kind < 0.6) { // random alnum soup of random length
    const len = Math.floor(rnd() * 40);
    let s = "";
    for (let i = 0; i < len; i++) s += pick("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".split(""));
    return s;
  }
  if (kind < 0.8) { // junk with symbols / short strings
    return pick(["", " ", "DE", "DE8", "!!@@##", "DExx370400440532013000", "DE89-3704-0044", "iban: DE89370400440532013000", "０１２３４"]);
  }
  // long space-padded valid one
  return "  DE89 3704 0044 0532 0130 00  ";
}
const batch = [];
for (let i = 0; i < 5000; i++) batch.push(randomCandidate());
const batchText = batch.join("\n") + "\n";
const batchOut = runFiles(MJS, { "cases.in": batchText })["cases.out"];
check("property test: 5000 generated lines match BigInt reference", batchOut === refProcess(batchText));

// ---- 4. File-mode edge cases ----
const edge = runFiles(MJS, {
  "a.in": "GB29NWBK60161331926819", // no trailing newline
  "b.in": "", // empty file
  "c.in": "DE89370400440532013000\r\n12345\r\n", // CRLF
  "d.in": "\n\n", // two empty lines
  "ignore.txt": "GB29NWBK60161331926819\n", // not an .in file
});
check("edge: no trailing newline", edge["a.out"] === "GB VALID\n", JSON.stringify(edge["a.out"]));
check("edge: empty file -> empty output", edge["b.out"] === "", JSON.stringify(edge["b.out"]));
check("edge: CRLF lines", edge["c.out"] === "DE VALID\nXX INVALID\n", JSON.stringify(edge["c.out"]));
check("edge: empty lines", edge["d.out"] === "XX INVALID\nXX INVALID\n", JSON.stringify(edge["d.out"]));
check("edge: non-.in file ignored", !("ignore.out" in edge));

// ---- 5. main.ts matches main.mjs ----
check("main.ts sample (pipe)", runPipe(TS, sampleIn) === sampleExpected);
const tsBatch = runFiles(TS, { "cases.in": batchText })["cases.out"];
check("main.ts property batch matches", tsBatch === batchOut);

// ---- 6. Performance: 300k plausible lines ----
const perfLines = [];
for (let i = 0; i < 300000; i++) {
  perfLines.push("DE" + String(10 + (i % 89)) + "3704004405320130" + String(100000 + i).slice(0, 6));
}
const perfText = perfLines.join("\n") + "\n";
const t0 = Date.now();
const perfOut = runFiles(MJS, { "big.in": perfText })["big.out"];
const elapsed = Date.now() - t0;
const perfArr = perfOut.split("\n");
let spotOk = perfArr.length === 300001 && perfArr[300000] === "";
for (const i of [0, 1, 999, 123456, 299999]) {
  if (perfArr[i] !== refVerdict(perfLines[i])) spotOk = false;
}
check("perf: 300k lines correct (spot-checked)", spotOk);
console.log(`perf: 300k lines (${(perfText.length / 1048576).toFixed(1)} MiB) processed in ${elapsed} ms including node startup`);

console.log(failures === 0 ? "\nALL TESTS PASSED" : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
