////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Paper } from '@mantine/core';
import { EDITOR_PATH } from '@pdf-editor/contracts';
import type { ReactNode } from 'react';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './StandalonePage.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page of its own that a link in an email opens. */
export const StandalonePage = ({ children }: { children: ReactNode }) => (
  <main className={classes.page}>
    <a className={classes.brand} href="/">
      <img src="/app/eight-mile-pdf-logo.png" alt="" />
      <span>
        Eight Mile <span className={classes.pdf}>PDF</span>
      </span>
    </a>
    <Paper className={classes.card}>{children}</Paper>
  </main>
);

export const Heading = ({ children }: { children: ReactNode }) => <h1 className={classes.heading}>{children}</h1>;

export const Words = ({ children }: { children: ReactNode }) => <p className={classes.words}>{children}</p>;

export const BackToEditor = () => (
  <Button component="a" href={EDITOR_PATH}>
    Back to the editor
  </Button>
);

export const tokenInAddress = (): string => new URLSearchParams(window.location.search).get('token') ?? '';
