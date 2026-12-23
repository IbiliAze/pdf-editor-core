////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { LEGAL_PAGES } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { COMPANY } from '../legal';
import { CHANGELOG_PATH, EIGHT_MILE_URL, SITE_NAME } from '../site';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './SiteFooter.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageLink from './PageLink';
import Report from './Report';
////////////////////////////////////////////////////////////////////////////////////////??

/** The foot of every page: who makes the editor and why it is free, the small print, and the way to reach us. */
const SiteFooter = () => (
  <footer className={styles.footer}>
    <div className={`container ${styles.parts}`}>
      <div className={styles.maker}>
        <p>
          {SITE_NAME} is free, built by{' '}
          <a href={EIGHT_MILE_URL} target="_blank" rel="noopener" className={styles.studio}>
            Eight Mile
          </a>
          , a studio that designs websites and builds web apps and SaaS products for businesses.
        </p>
        <p className={styles.company}>
          {COMPANY.name}, registered in {COMPANY.registeredIn}, company number {COMPANY.companyNumber}. Registered office: {COMPANY.registeredOffice}.
        </p>
      </div>
      <Report />
      <nav aria-label="About this site">
        <ul className={styles.links}>
          {LEGAL_PAGES.map(({ path, label }) => (
            <li key={path}>
              <PageLink href={path} className={styles.link}>
                {label}
              </PageLink>
            </li>
          ))}
          <li>
            <PageLink href={CHANGELOG_PATH} className={styles.link}>
              What is new
            </PageLink>
          </li>
        </ul>
      </nav>
    </div>
  </footer>
);

export default SiteFooter;
