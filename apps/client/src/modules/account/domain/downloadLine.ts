const KB = 1024;
const MB = KB * KB;

/** A file's size, as a person would say it. */
export const sizeLabel = (bytes: number): string => {
  if (!bytes) return '—';
  if (bytes < KB) return `${bytes} B`;
  return bytes < MB ? `${Math.round(bytes / KB)} KB` : `${(bytes / MB).toFixed(1)} MB`;
};

export const pagesLabel = (pages: number): string => `${pages} page${pages === 1 ? '' : 's'}`;
