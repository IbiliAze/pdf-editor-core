////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EIGHTMILE_HOME, eightmileUrl } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Brand.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** The product's mark and name, which lead to who makes it. Where there is no room, the mark alone. */
const Brand = ({ mark = false }: { mark?: boolean }) => (
  <a
    className={classes.brand}
    href={eightmileUrl('brand', EIGHTMILE_HOME)}
    target="_blank"
    rel="noopener"
    aria-label="Eight Mile PDF, opens eightmile.co.uk in a new tab"
  >
    <img className={classes.mark} src="/app/eight-mile-pdf-logo.png" alt="" />
    {!mark && (
      <span className={classes.name}>
        Eight Mile <span>PDF</span>
      </span>
    )}
  </a>
);

export default Brand;
