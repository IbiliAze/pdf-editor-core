////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { REPORT_URL } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './Report.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The way to tell us that something is wrong or missing. It is public and belongs to somebody else, so whoever follows it
 * is told that before they do.
 */
const Report = ({ lead }: { lead?: string }) => (
  <p className={styles.report}>
    {lead && `${lead} `}
    <a href={REPORT_URL} target="_blank" rel="noopener noreferrer" className={styles.link}>
      Report a problem or idea
    </a>
    . It opens GitHub, where you need an account, and everyone can read what is posted there. Leave out private details, and never attach a private PDF.
  </p>
);

export default Report;
