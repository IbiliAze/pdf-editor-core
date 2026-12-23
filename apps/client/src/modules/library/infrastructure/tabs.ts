/** What one tab tells the others: which documents it has removed, and that the list or the choice is another one now. */
export interface TabNews {
  removed?: readonly string[] | 'all';
}

export interface Tabs {
  tell: (news: TabNews) => void;
  close: () => void;
}

const NOBODY: Tabs = { tell: () => undefined, close: () => undefined };

/** The other tabs that have the editor open. A browser that cannot reach them has each tab find out as it saves. */
export const listenToTabs = (hear: (news: TabNews) => void): Tabs => {
  if (typeof BroadcastChannel === 'undefined') return NOBODY;
  const channel = new BroadcastChannel('em-pdf-library');
  channel.onmessage = ({ data }: MessageEvent<TabNews>) => hear(data);
  return { tell: news => channel.postMessage(news), close: () => channel.close() };
};
