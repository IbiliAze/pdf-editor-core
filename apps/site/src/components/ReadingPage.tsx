////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactNode } from 'react';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './ReadingPage.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page that is read: its title, a line under it, and its text on one card, no wider than is easy to read. */
const ReadingPage = ({ title, under, children }: ReadingPageProps) => (
  <div className={styles.page}>
    <h1 className={styles.title}>{title}</h1>
    <p className={styles.under}>{under}</p>
    <article className={styles.text}>{children}</article>
  </div>
);

/** A titled part of it. */
export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2>{title}</h2>
    {children}
  </section>
);

interface ReadingPageProps {
  title: string;
  under: ReactNode;
  children: ReactNode;
}

export default ReadingPage;
