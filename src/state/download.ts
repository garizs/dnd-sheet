/** The file picker and Web Share work on phones; the download remains available on desktop. */
export async function exportFile(text: string, name: string, options: { download?: boolean } = {}): Promise<void> {
  const filename = name.replace(/[\\/:*?"<>|]/g, "_");
  const file = new File([text], filename, { type: "application/json" });
  try {
    if (!options.download && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: filename });
      return;
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    // A browser can advertise file sharing and still deny it. Keep the download usable.
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  // Some mobile browsers start reading the object URL after the click handler returns.
  window.setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
