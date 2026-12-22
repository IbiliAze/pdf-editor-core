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
  /** Each kept as it is when it is not given. */
  open: (view: AccountView, more?: { email?: string; waiting?: (() => Promise<void>) | null }) => void;
  close: () => void;
}

/** What the account dialog shows. Who is signed in is for the server to say, so it is not here. */
export const useAccountDialog = create<AccountDialog>()(set => ({
  view: null,
  email: '',
  waiting: null,
  open: (view, more) => set({ view, ...more }),
  close: () => set({ view: null, waiting: null }),
}));

/** Starts the download that was waiting, and closes the dialog it waited behind. */
export const startWaiting = async (): Promise<void> => {
  const { waiting, close } = useAccountDialog.getState();
  close();
  await waiting?.();
};
