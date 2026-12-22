////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EDITOR_PATH } from '@pdf-editor/contracts';
import type { ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page of its own that a link in an email opens. */
export const StandalonePage = ({ children }: { children: ReactNode }) => (
  <div className="standalone">
    <a className="brand" href="/">
      <span className="brand-mark">
        <img src="/app/eight-mile-pdf-logo.png" alt="" />
      </span>
      <span className="brand-name">
        Eight Mile <span>PDF</span>
      </span>
    </a>
    <div className="standalone-card">{children}</div>
  </div>
);

export const BackToEditor = () => (
  <a className="btn primary" href={EDITOR_PATH}>
    Back to the editor
  </a>
);

export const tokenInAddress = (): string => new URLSearchParams(window.location.search).get('token') ?? '';
