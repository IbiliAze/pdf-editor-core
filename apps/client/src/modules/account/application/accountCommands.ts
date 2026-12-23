////////////////////////////////////////////////////////////////////////////////////?STORE
import type { AppDispatch } from '../../../store/configureStore';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { showFoot, type Command } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useAccountDialog } from './accountDialog';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Standing } from '../domain/standing';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { accountApi } from '../infrastructure/accountApi';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the commands go by: they are no components, so who is at this browser is told to them. */
let known: { standing: Standing; dispatch: AppDispatch | null } = { standing: 'unknown', dispatch: null };

/** Tells the commands who is at this browser, until the function it gives back is called. */
export const tellCommands = (standing: Standing, dispatch: AppDispatch): (() => void) => {
  known = { standing, dispatch };
  return () => {
    known = { standing: 'unknown', dispatch: null };
  };
};

const isSignedIn = (): boolean => known.standing === 'confirmed' || known.standing === 'unconfirmed';

/** Nothing is offered until the server has said who this is, nor while it does not answer. */
export const ACCOUNT_COMMANDS: Command[] = [
  {
    id: 'sign-in',
    label: 'Sign in or create an account',
    words: 'log in login sign up register',
    order: 70,
    enabled: () => known.standing === 'none',
    run: () => useAccountDialog.getState().open('signin', { waiting: null }),
  },
  {
    id: 'confirm-email',
    label: 'Confirm your email address',
    words: 'account verify',
    order: 70,
    enabled: () => known.standing === 'unconfirmed',
    run: () => useAccountDialog.getState().open('sent'),
  },
  {
    id: 'account',
    label: 'Your account',
    words: 'profile email recent downloads news',
    order: 71,
    enabled: isSignedIn,
    run: () => {
      showFoot();
      useAccountDialog.setState({ menuOpen: true });
    },
  },
  {
    id: 'sign-out',
    label: 'Sign out',
    words: 'log out logout account',
    order: 72,
    enabled: isSignedIn,
    run: () => void known.dispatch?.(accountApi.endpoints.signOut.initiate(undefined, { track: false })),
  },
];
