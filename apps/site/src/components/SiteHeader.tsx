////////////////////////////////////////////////////////////////////////////////////?UTILS
import { HEADER_LANDINGS } from '../content/landings';
import { editorUrl } from '../site';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './SiteHeader.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Brand from './Brand';
import ButtonLink from './ButtonLink';
import TaskNav from './TaskNav';
import ThemeToggle from './ThemeToggle';
////////////////////////////////////////////////////////////////////////////////////////??

/** The bar at the top of every page: a pane of frosted glass that floats over it, as the editor's own does. */
const SiteHeader = () => (
  <header className={styles.header}>
    <div className="container">
      <div className={styles.bar}>
        <Brand />
        <TaskNav tasks={HEADER_LANDINGS.map(({ path, label }) => ({ path, label }))} />
        <div className={styles.end}>
          <ThemeToggle />
          <ButtonLink href={editorUrl()} quiet>
            Open editor
          </ButtonLink>
        </div>
      </div>
    </div>
  </header>
);

export default SiteHeader;
