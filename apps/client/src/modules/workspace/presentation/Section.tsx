////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useId, type ReactNode } from 'react';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Section.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** One thing a panel is about, under its name. */
const Section = ({ title, children }: { title: string; children: ReactNode }) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className={classes.section}>
      <h2 id={id} className={classes.title}>
        {title}
      </h2>
      {children}
    </section>
  );
};

export default Section;
