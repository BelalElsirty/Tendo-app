/**
 * Reads an amount the user typed, or null if it isn't a single number. Many phone keyboards only offer
 * a comma as the decimal separator, so `1,5` is 1.5. Commas that group digits in threes (`10,000`)
 * are thousands separators, except after a leading zero (`0,125`).
 */
export function parseAmount(text: string): number | null {
  const t = text.trim();
  const plain = /^[1-9]\d{0,2}(,\d{3})+(\.\d*)?$/.test(t) ? t.replace(/,/g, '') : t.replace(',', '.');
  return /^(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}
