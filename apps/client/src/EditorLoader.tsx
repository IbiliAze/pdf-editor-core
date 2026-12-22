'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import dynamic from 'next/dynamic';
////////////////////////////////////////////////////////////////////////////////////////??

/** Loaded in the browser alone: pdf.js needs one, and there is nothing of a document for a server to draw. */
const EditorLoader = dynamic(() => import('./EditorApp'), { ssr: false, loading: () => <div className="notice info">Opening the editor…</div> });

export default EditorLoader;
