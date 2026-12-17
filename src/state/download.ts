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

const downloadError = "Не удалось скачать файл. Проверьте, разрешены ли загрузки в браузере.";

export function downloadFile(text: string, name: string, commit = (send: () => void) => send()) {
  let url: string;
  let link: HTMLAnchorElement;
  try {
    link = document.createElement("a");
    link.download = name.replace(/[\\/:*?"<>|]/g, "_");
    url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  } catch {
    throw new Error(downloadError);
  }
  link.href = url;
  try {
    commit(() => {
      try {
        document.body.append(link);
        link.click();
      } catch {
        throw new Error(downloadError);
      }
    });
  } finally {
    link.remove();
    // Some mobile browsers start reading the object URL after the click handler returns.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
