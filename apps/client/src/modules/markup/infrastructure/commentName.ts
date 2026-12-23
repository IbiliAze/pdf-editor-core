const KEY = 'em-pdf-comment-name';

/** The name that somebody signs comments with, in this browser only. Null until it was asked for; it may have been left empty. */
export const loadCommentName = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export const saveCommentName = (name: string): void => {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // Storage is full or blocked. The name still does until the tab is closed.
  }
};
