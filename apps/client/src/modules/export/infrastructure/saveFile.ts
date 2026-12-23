/** How long the browser is given to read the file before its address is taken back. Taking it back at once can lose the download. */
const KEEP_MS = 4_000;

/** Hands bytes to the browser as a download. */
export const saveFile = (bytes: Uint8Array | Blob, name: string, mime: string): void => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, KEEP_MS);
};
