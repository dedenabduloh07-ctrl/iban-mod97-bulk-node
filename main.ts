// Bulk IBAN checksum validator (Node.js standard library only).
//
// Reads the single test file in /input and writes one answer line per
// input line to the matching file in /output: "CC VALID" or "CC INVALID",
// where CC is the first two non-space characters upper-cased when both are
// ASCII letters, and "XX" otherwise.
//
// A line is valid when, with spaces removed and letters upper-cased, it is
// 15 to 34 characters, matches /^[A-Z]{2}\d{2}[A-Z0-9]+$/, and the ISO 13616
// mod-97 check passes: move the first four characters to the end, expand
// each letter A-Z to 10-35, and the resulting integer is 1 mod 97. No list
// of countries or country lengths is consulted.
//
// Speed notes: the whole input is scanned as raw bytes with no per-line
// string work. The mod-97 remainder is built in a single left-to-right
// pass (a prefix remainder for the first four characters and a suffix
// remainder for the rest, combined at the end of the line), and as soon as
// a line is known to be invalid the rest of it is skipped with the native
// Buffer newline search. Answer lines come from a prebuilt table.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

// Byte classification table: -1 = anything else, -2 = space, otherwise the
// decimal value the character contributes (digit 0-9, letter 10-35).
const VALUE = new Int8Array(256).fill(-1);
VALUE[32] = -2;
for (let d = 0; d <= 9; d++) VALUE[48 + d] = d;
for (let i = 0; i < 26; i++) {
  VALUE[65 + i] = 10 + i;
  VALUE[97 + i] = 10 + i;
}
// Powers of ten modulo 97, for combining prefix and suffix remainders.
// Derived rather than hand-tabulated so the values cannot drift from 97.
const POW10 = Array.from({ length: 9 }, (_, i) => 10 ** i % 97);
// Every possible answer line, indexed by (first letter, second letter).
const ANSWERS: string[] = [];
for (let a = 0; a < 26; a++) {
  for (let b = 0; b < 26; b++) {
    const cc = String.fromCharCode(65 + a, 65 + b);
    ANSWERS.push(cc + " INVALID\n", cc + " VALID\n");
  }
}
const XX_INVALID = "XX INVALID\n";

function solve(data: Buffer): string {
  const out: string[] = [];
  const n = data.length;
  let i = 0;
  while (i < n) {
    let pos = 0; // non-space characters seen on this line
    let cc = -1; // answer-table index once both country letters are known
    let first = -1; // first letter, 0-25
    let prefix = 0; // mod-97 remainder of the first four characters
    let prefixDigits = 0; // decimal digits those characters expand to
    let suffix = 0; // mod-97 remainder of the remaining characters
    let bad = false;
    while (i < n) {
      const byte = data[i++];
      if (byte === 10) break;
      const v = VALUE[byte];
      if (v === -2) continue; // spaces are removed
      if (pos === 0) {
        if (v < 10) { bad = true; break; } // first character not a letter
        first = v - 10;
      } else if (pos === 1) {
        if (v < 10) { bad = true; break; } // second character not a letter
        cc = (first * 26 + (v - 10)) * 2;
      } else if (pos < 4) {
        if (v < 0 || v > 9) { bad = true; break; } // check digits
      } else if (v < 0) {
        bad = true; break; // body must be alphanumeric
      }
      if (pos >= 34) { bad = true; break; } // longer than any IBAN
      if (pos < 4) {
        if (v > 9) { prefix = (prefix * 100 + v) % 97; prefixDigits += 2; }
        else { prefix = (prefix * 10 + v) % 97; prefixDigits += 1; }
      } else if (v > 9) {
        suffix = (suffix * 100 + v) % 97;
      } else {
        suffix = (suffix * 10 + v) % 97;
      }
      pos++;
    }
    if (bad) {
      // The answer is already decided; skip to the next line natively.
      // (When the bad byte was the newline itself there is nothing to skip,
      // but that path never sets bad.)
      const nl = data.indexOf(10, i);
      i = nl === -1 ? n : nl + 1;
      out.push(cc === -1 ? XX_INVALID : ANSWERS[cc]);
    } else if (cc === -1) {
      out.push(XX_INVALID); // empty, spaces only, or a single letter
    } else {
      const valid =
        pos >= 15 && (suffix * POW10[prefixDigits] + prefix) % 97 === 1;
      out.push(ANSWERS[cc + (valid ? 1 : 0)]);
    }
  }
  return out.join("");
}

const inputName = readdirSync("/input").find((name) => name.endsWith(".in"));
if (inputName === undefined) throw new Error("no .in file in /input");
const answers = solve(readFileSync("/input/" + inputName));
writeFileSync("/output/" + inputName.replace(/\.in$/, ".out"), answers);
