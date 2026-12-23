////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactNode } from 'react';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './PanelBody.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a panel shows, scrolling where there is more than fits, and under it what stays in sight. */
const PanelBody = ({ children, foot, flush = false }: { children: ReactNode; foot?: ReactNode; flush?: boolean }) => (
  <>
    <div className={classes.body} data-flush={flush || undefined}>
      {children}
    </div>
    {foot && <div className={classes.foot}>{foot}</div>}
  </>
);

export default PanelBody;
