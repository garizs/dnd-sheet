/**
 * JSON files may pass through editors that read UTF-8 as Windows-1251.
 * Escape UTF-16 code units (including both halves of emoji) after stringify
 * so keys, quotes and literal backslash sequences round-trip unchanged.
 */
export function fileJson(value: object, space?: number): string {
  return JSON.stringify(value, null, space).replace(/[\u0080-\uffff]/g,
    unit => "\\u" + unit.charCodeAt(0).toString(16).padStart(4, "0"));
}

// One non-ASCII character occupies at most three times its UTF-8 byte count
// in escaped JSON. Keep the original payload limit and a bounded file read.
export const maxEscapeExpansion = 3;
const encoder = new TextEncoder();

export function fitsFileJson(text: string, limit: number): boolean {
  if (text.length > maxEscapeExpansion * limit) return false;
  if (encoder.encode(text).byteLength <= limit) return true;
  // Only discount non-ASCII escapes. Match escaped backslashes first, so a
  // literal "\\u0410" still counts in full. Parse the original text as usual.
  const measured = text.replace(/\\\\|\\u([0-9a-fA-F]{4})/g, (raw, hex) => {
    const code = parseInt(hex, 16);
    return code >= 0x80 ? String.fromCharCode(code) : raw;
  });
  return encoder.encode(measured).byteLength <= limit;
}
