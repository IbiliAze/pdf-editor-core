////////////////////////////////////////////////////////////////////////////////??PACKAGES
import Link from 'next/link';
import type { ComponentProps } from 'react';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * A link from one page of the site to another. Next would fetch every page a link leads to as soon as the link is in view:
 * some twenty requests for one page that is read to its foot. nginx counts each of them against the visitor's address, which
 * an office may share. The pages are small, so they are fetched when a link is followed.
 */
const PageLink = (props: Omit<ComponentProps<typeof Link>, 'prefetch'>) => <Link {...props} prefetch={false} />;

export default PageLink;
