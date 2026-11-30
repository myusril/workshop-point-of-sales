import type { ReceiptTemplate } from "@workshop-pos/core";

/**
 * ESC/POS command encoder for 58/80 mm thermal paper.
 *
 * The bytes are produced here, independent of any SDK, so a printer pilot can
 * swap the transport without touching layout. Characters outside the printer's
 * default code page are transliterated (`−` → `-`, `—` → `-`, `×` → `x`) so an
 * amount or a stamp never turns into a control byte.
 */

const ESC = 0x1b;
const GS = 0x1d;

const TRANSLITERATION: Record<string, string> = {
  "\u2212": "-",
  "\u2014": "-",
  "\u2013": "-",
  "\u2022": "*",
  "\u00d7": "x",
  "\u00a0": " ",
};

/**
 * Latin letters NFKD does not decompose. Everything else accented is folded by
 * dropping the combining mark after NFKD (`É` → `E`), so a printer that only
 * speaks ASCII never receives a `?` in place of a letter (H2).
 */
const LATIN_FOLD: Record<string, string> = {
  "\u00c6": "AE",
  "\u00e6": "ae",
  "\u0152": "OE",
  "\u0153": "oe",
  "\u00df": "ss",
  "\u00d8": "O",
  "\u00f8": "o",
  "\u0110": "D",
  "\u0111": "d",
  "\u0141": "L",
  "\u0142": "l",
  "\u00de": "TH",
  "\u00fe": "th",
  "\u00d0": "D",
  "\u00f0": "d",
  "\u0130": "I",
  "\u0131": "i",
};

const COMBINING_MARK = /\p{M}/u;

export function toPrinterAscii(text: string): string {
  let output = "";
  for (const character of text.normalize("NFKD")) {
    // NFKD turns `É` into `E` + U+0301; the printer has no glyph for the mark,
    // so it must be dropped rather than encoded as `?`.
    if (COMBINING_MARK.test(character)) continue;
    const replacement = TRANSLITERATION[character] ?? LATIN_FOLD[character];
    if (replacement !== undefined) {
      output += replacement;
      continue;
    }
    const code = character.codePointAt(0) ?? 0;
    output += code >= 0x20 && code <= 0x7e ? character : "?";
  }
  return output;
}

export function encodeEscPos(template: ReceiptTemplate): Uint8Array {
  const bytes: number[] = [ESC, 0x40]; // initialize
  bytes.push(ESC, 0x61, 0x00); // left align
  for (const row of template.rows) {
    const line = toPrinterAscii(row).slice(0, template.columns);
    // DESIGN §3.5: the grand total is emphasised. The 80 mm grid is not
    // verified in this task, so it keeps its previous (non-bold) emphasis.
    const emphatic = template.columns === 32 && /^\s*TOTAL\b/.test(row);
    if (emphatic) bytes.push(ESC, 0x45, 0x01); // bold on
    for (const character of line) {
      bytes.push(character.charCodeAt(0));
    }
    if (emphatic) bytes.push(ESC, 0x45, 0x00); // bold off
    bytes.push(0x0a);
  }
  bytes.push(0x0a, 0x0a, 0x0a);
  bytes.push(GS, 0x56, 0x00); // full cut
  return Uint8Array.from(bytes);
}
