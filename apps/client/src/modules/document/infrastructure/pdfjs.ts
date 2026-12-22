////////////////////////////////////////////////////////////////////////////////??PACKAGES
import * as pdfjsLib from 'pdfjs-dist';
////////////////////////////////////////////////////////////////////////////////////////??

// The bundler gives the worker an address of its own under `/app/_next/static`, and this is how it is asked for one.
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

export { pdfjsLib };
export type { PDFDocumentProxy, PDFPageProxy, PageViewport } from 'pdfjs-dist';
