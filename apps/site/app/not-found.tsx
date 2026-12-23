////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Metadata } from 'next';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { HOME_PATH } from '../src/site';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './not-found.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ButtonLink from '../src/components/ButtonLink';
import Report from '../src/components/Report';
////////////////////////////////////////////////////////////////////////////////////////??

export const metadata: Metadata = { title: 'Page not found – Eight Mile PDF' };

/** What an address that is no page answers, with a 404. */
const NotFound = () => (
  <div className={`container ${styles.page}`}>
    <h1 className={styles.title}>This page could not be found</h1>
    <p className={styles.text}>The address may be mistyped, or the page may have moved.</p>
    <ButtonLink href={HOME_PATH}>Go to the home page</ButtonLink>
    <div className={styles.help}>
      <Report lead="Did a link of ours bring you here?" />
    </div>
  </div>
);

export default NotFound;
