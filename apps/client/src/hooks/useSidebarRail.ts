////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useSyncExternalStore } from 'react';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { setSidebarRail, sidebarRailShown, subscribeAppearance } from '../theme/appearance';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Whether the sidebar is folded to its rail, and the way to fold or open it; the choice is kept in this browser
 * and shown on `<html data-sidebar>` (`appearance.ts`). The stylesheets read that attribute, so the page paints folded
 * before React runs; this value is for what CSS cannot say, such as the fold button's name. The server, and the first
 * render after it, take the sidebar as open.
 */
export const useSidebarRail = (): [boolean, (rail: boolean) => void] => {
  // Hooks
  const rail = useSyncExternalStore(subscribeAppearance, sidebarRailShown, () => false);

  return [rail, setSidebarRail];
};
