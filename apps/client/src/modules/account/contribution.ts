////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Contribution } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ACCOUNT_COMMANDS } from './application/accountCommands';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import AccountDialog from './presentation/AccountDialog';
import AccountGate from './presentation/AccountGate';
import AccountMenu from './presentation/AccountMenu';
////////////////////////////////////////////////////////////////////////////////////////??

export const account: Contribution = {
  name: 'account',
  commands: ACCOUNT_COMMANDS,
  footItems: [{ name: 'account', order: 10, Component: AccountMenu }],
  hosts: [
    { name: 'account-gate', Component: AccountGate },
    { name: 'account-dialog', Component: AccountDialog },
  ],
};
