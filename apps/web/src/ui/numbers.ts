/** Reads a number typed the French way ("78,4") or the English way ("78.4"). */
export function parseDecimal(text: string): number | null {
  const normalized = text.trim().replace(/\s/g, '').replace(',', '.');
  if (normalized === '' || !/^\d+(\.\d+)?$/.test(normalized)) return null;
  return Number(normalized);
}

const oneDecimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

/** "78,4". */
export const formatDecimal = (value: number) => oneDecimal.format(value);

/** "−1,2" / "+0,4" / "0", with a real minus sign. */
export function formatSigned(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (rounded === 0) return '0';
  return `${rounded < 0 ? '−' : '+'}${oneDecimal.format(Math.abs(rounded))}`;
}
