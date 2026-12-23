////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////////////??

export type AccountView = 'signin' | 'signup' | 'sent' | 'forgot' | 'forgot-sent' | 'delete' | 'deleted';

interface AccountDialog {
  view: AccountView | null;
  /** The address that was typed last, for the views that follow. */
  email: string;
  /** The download that waits for an account. It starts by itself once there is one. */
  waiting: (() => Promise<void>) | null;
  /** When the confirmation email was last asked for in this tab, in milliseconds. */
  sentAt: number | null;
  /** Whether the menu of the account that is signed in is open. */
  menuOpen: boolean;
  /** Each kept as it is when it is not given. */
  open: (view: AccountView, more?: { email?: string; waiting?: (() => Promise<void>) | null; sentAt?: number }) => void;
  close: () => void;
}

/** What the account dialog and its menu show. Who is signed in is for the server to say, so it is not here. */
export const useAccountDialog = create<AccountDialog>()(set => ({
  view: null,
  email: '',
  waiting: null,
  sentAt: null,
  menuOpen: false,
  open: (view, more) => set({ view, menuOpen: false, ...more }),
  close: () => set({ view: null, waiting: null }),
}));

/** Starts the download that was waiting, and closes the dialog it waited behind. */
export const startWaiting = async (): Promise<void> => {
  const { waiting, close } = useAccountDialog.getState();
  close();
  await waiting?.();
};
