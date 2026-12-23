////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { useAppDispatch } from '../../../store/hooks';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { setDownloadGate } from '../../export';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { tellCommands } from '../application/accountCommands';
import { accountGate } from '../application/downloadGate';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { captureSource } from '../infrastructure/sourceStorage';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useStanding } from '../application/useStanding';
////////////////////////////////////////////////////////////////////////////////////////??

/** Shows nothing. It stands between the editor and its downloads for as long as the editor is open. */
const AccountGate = () => {
  const dispatch = useAppDispatch();
  const { standing } = useStanding();
  useEffect(captureSource, []);
  useEffect(() => setDownloadGate(accountGate(dispatch)), [dispatch]);
  useEffect(() => tellCommands(standing, dispatch), [standing, dispatch]);
  return null;
};

export default AccountGate;
