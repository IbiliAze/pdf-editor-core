declare module '../../workspace/application/contracts' {
  interface ExportOptions {
    /** How fine the pictures of pages are, in dots to the inch. */
    pictureDpi?: number;
  }
}

export const RESOLUTIONS = [
  { dpi: 72, label: '72 dpi (small, for a screen)' },
  { dpi: 150, label: '150 dpi' },
  { dpi: 300, label: '300 dpi (large, for printing)' },
] as const;
export const USUAL_DPI = 150;
