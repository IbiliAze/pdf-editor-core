'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Loader } from '@mantine/core';
import dynamic from 'next/dynamic';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './EditorLoader.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const Opening = () => (
  <div role="status" className={classes.opening}>
    <Loader aria-hidden />
    Opening the editor…
  </div>
);

/** Loaded in the browser alone: pdf.js needs one, and there is nothing of a document for a server to draw. */
const EditorLoader = dynamic(() => import('./EditorApp'), { ssr: false, loading: Opening });

export default EditorLoader;
