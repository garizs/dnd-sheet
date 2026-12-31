/** The file picker and Web Share work on phones; the download remains available on desktop. */
export async function exportFile(text: string, name: string): Promise<void> {
  const filename = name.replace(/[\\/:*?"<>|]/g, "_");
  try {
    if (navigator.canShare) {
      const file = new File([text], filename, { type: "application/json" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return;
      }
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    // A browser can advertise file sharing and still deny it. Keep the download usable.
  }
  downloadFile(text, filename);
}

function downloadFile(text: string, name: string) {
  let url: string | undefined;
  const link = document.createElement("a");
  try {
    link.download = name;
    link.href = url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    document.body.append(link);
    link.click();
  } catch {
    throw new Error("Не удалось скачать файл. Проверьте, разрешены ли загрузки в браузере.");
  } finally {
    link.remove();
    // Some mobile browsers start reading the object URL after the click handler returns.
    const old = url;
    if (old) window.setTimeout(() => URL.revokeObjectURL(old), 60_000);
  }
}
