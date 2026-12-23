'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { usePathname } from 'next/navigation';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './TaskNav.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageLink from './PageLink';
////////////////////////////////////////////////////////////////////////////////////////??

/** What most people come for, in the header of a wide window. Everything else, and all of it in a narrow one, is at the foot of each page. */
const TaskNav = ({ tasks }: { tasks: ReadonlyArray<{ path: string; label: string }> }) => {
  const pathname = usePathname();

  return (
    <nav aria-label="Tasks" className={styles.nav}>
      <ul className={styles.links}>
        {tasks.map(({ path, label }) => (
          <li key={path}>
            <PageLink href={path} className={styles.link} aria-current={path === pathname ? 'page' : undefined}>
              {label}
            </PageLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};

export default TaskNav;
