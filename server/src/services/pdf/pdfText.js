/**
 * PDFKit's built-in Helvetica only has Latin (WinAnsi) characters. AI text often
 * contains typographic characters it can't draw (non-breaking hyphens, arrows,
 * check marks), which come out blank or as the wrong glyph. Map them to safe
 * equivalents before drawing.
 */
const REPLACEMENTS = [
  [/[‐‑‒−­]/g, "-"], // hyphen variants, minus sign, soft hyphen
  [/[–]/g, "–"], // en dash is in WinAnsi: keep
  [/[→⟶⇒]/g, "->"],
  [/[←]/g, "<-"],
  [/[✓✔✅]/g, "+"],
  [/[✗✘❌]/g, "x"],
  [/[•●▪■]/g, "•"], // bullets -> WinAnsi bullet
  [/[≤]/g, "<="],
  [/[≥]/g, ">="],
  [/[     ]/g, " "], // odd spaces
  [/[​‌‍﻿]/g, ""], // zero-width
];

// Characters Helvetica (WinAnsi) can draw beyond Latin-1.
const WINANSI_EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
const DRAWABLE = `\\u0000-\\u00FF${WINANSI_EXTRA}`;
const UNDRAWABLE = new RegExp(`[^${DRAWABLE}]+(?:\\s+[^${DRAWABLE}]+)*`, "g");

const cleanPdfText = (value) => {
  if (typeof value !== "string") return value;
  let out = value;
  for (const [re, rep] of REPLACEMENTS) out = out.replace(re, rep);
  // Other scripts (e.g. Devanagari, Telugu) can't be drawn: mark them instead of printing garbage.
  return out.replace(UNDRAWABLE, "[non-English speech]");
};

/** Make every doc.text / heightOfString / widthOfString call use cleaned text. */
const patchDocText = (doc) => {
  for (const name of ["text", "heightOfString", "widthOfString"]) {
    const original = doc[name].bind(doc);
    doc[name] = (value, ...rest) => original(cleanPdfText(value), ...rest);
  }
  return doc;
};

module.exports = { cleanPdfText, patchDocText };
