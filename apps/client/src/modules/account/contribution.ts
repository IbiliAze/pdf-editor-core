////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Contribution } from '../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import AccountDialog from './presentation/AccountDialog';
import AccountGate from './presentation/AccountGate';
import AccountMenu from './presentation/AccountMenu';
////////////////////////////////////////////////////////////////////////////////////////??

export const account: Contribution = {
  name: 'account',
  barItems: [{ name: 'account', order: 10, Component: AccountMenu }],
  hosts: [
    { name: 'account-gate', Component: AccountGate },
    { name: 'account-dialog', Component: AccountDialog },
  ],
};
