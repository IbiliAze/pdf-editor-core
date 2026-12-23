////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { isEditorPath } from '../site';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './Button.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageLink from './PageLink';
////////////////////////////////////////////////////////////////////////////////////////??

/** A link drawn as a button: the one main button of its page, or the quiet one of the header. To the editor it is a plain `<a>`, a full load of the other app. */
const ButtonLink = ({ href, quiet = false, children }: ButtonLinkProps) => {
  const className = `${styles.button} ${quiet ? `${styles.quiet} ${styles.small}` : `${styles.primary} ${styles.large}`}`;

  return isEditorPath(href) ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <PageLink href={href} className={className}>
      {children}
    </PageLink>
  );
};

interface ButtonLinkProps {
  href: string;
  quiet?: boolean;
  children: ReactNode;
}

export default ButtonLink;
