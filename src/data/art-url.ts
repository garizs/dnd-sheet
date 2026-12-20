/** Increment the packing version whenever size or encoding changes. URLs are immutable. */
export function packedName(file: string, hash: string): string {
  return "bg3-p2-" + hash.slice(0, 24) + file.slice(file.lastIndexOf("."));
}
