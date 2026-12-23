/** Reads 1250.5, 1,250.50, 1.250,5, 1 250,5 and 1,5. Null when it is not a number. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/[\s_]/g, "");
  if (!/^[+-]?[\d.,]*\d[\d.,]*$/.test(clean)) return null;
  const commaGroups = /^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(clean);
  // One dot with three digits after it is a decimal, two or more can only be groups.
  const dotGroups = /^[+-]?\d{1,3}(\.\d{3})+(\.\d{3}|,\d*)$/.test(clean);
  const plain = commaGroups ? clean.replaceAll(",", "") : dotGroups ? clean.replaceAll(".", "").replace(",", ".") : clean.replace(",", ".");
  const value = Number(plain);
  return Number.isFinite(value) ? value : null;
}
