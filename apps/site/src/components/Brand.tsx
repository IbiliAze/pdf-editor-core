////////////////////////////////////////////////////////////////////////////////////?UTILS
import { HOME_PATH, LOGO_PATH } from '../site';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './Brand.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageLink from './PageLink';
////////////////////////////////////////////////////////////////////////////////////////??

/** The product's mark and name, which lead home. The mark stands beside the name, so it has no words of its own. */
const Brand = () => (
  <PageLink href={HOME_PATH} className={styles.brand}>
    <img src={LOGO_PATH} alt="" width={30} height={30} className={styles.mark} />
    <span className={styles.name}>
      <span className={styles.maker}>Eight Mile </span>
      <span className={styles.product}>PDF</span>
    </span>
  </PageLink>
);

export default Brand;
