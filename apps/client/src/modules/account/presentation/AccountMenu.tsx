////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button, Checkbox, Popover } from '@mantine/core';
import { eightmileUrl } from '@pdf-editor/contracts';
import { IconChevronUp, IconUser } from '@eightmile/icons/dynamic';
import { useLayoutEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useAccountDialog } from '../application/accountDialog';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { pagesLabel, sizeLabel } from '../domain/downloadLine';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { useListDownloadsQuery, usePutPreferencesMutation, useSignOutMutation } from '../infrastructure/accountApi';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useStanding } from '../application/useStanding';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './AccountMenu.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const SHOWN = 12;

const Downloads = () => {
  // Asked for on every opening, so a download made on another device is there too.
  const { currentData, isFetching, isError } = useListDownloadsQuery(undefined, { refetchOnMountOrArgChange: true });
  const downloads = currentData?.downloads.slice(0, SHOWN);
  return (
    <section aria-label="Recent downloads" className={classes.downloads}>
      <h3 className={classes.heading}>Recent downloads</h3>
      {!downloads && isFetching && <p className={classes.quiet}>Loading…</p>}
      {isError && <p className={classes.quiet}>Your downloads could not be loaded. Open this menu again to retry.</p>}
      {downloads?.length === 0 && <p className={classes.quiet}>No downloads yet.</p>}
      {downloads && downloads.length > 0 && (
        // It scrolls, so the keyboard has to be able to get to it.
        <ul tabIndex={0} aria-label="Recent downloads" className={classes.list}>
          {downloads.map(({ id, filename, pageCount, byteSize, createdAt }) => (
            <li key={id}>
              <span className={classes.file} title={filename}>
                {filename}
              </span>
              <span className={classes.quiet}>
                {pagesLabel(pageCount)} · {sizeLabel(byteSize)} · {new Date(createdAt).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** At the foot of the tools: a way to sign in, or whose account this is and what it holds. */
const AccountMenu = ({ folded }: { folded: boolean }) => {
  const { standing, account } = useStanding();
  const open = useAccountDialog(s => s.open);
  const isOpen = useAccountDialog(s => s.menuOpen);
  const setIsOpen = (menuOpen: boolean) => useAccountDialog.setState({ menuOpen });
  const target = useRef<HTMLButtonElement>(null);
  // A command opens it as well. On a phone that is at the foot of a sheet, and a menu is not shown beside what is out of sight.
  useLayoutEffect(() => {
    if (isOpen) target.current?.scrollIntoView({ block: 'nearest' });
  }, [isOpen]);
  const [signOut] = useSignOutMutation();
  const [putPreferences] = usePutPreferencesMutation();

  if (standing === 'none') {
    const signIn = () => open('signin', { waiting: null });
    return folded ? (
      <ActionIcon aria-label="Sign in" title="Sign in" className={classes.alone} onClick={signIn}>
        <IconUser size={20} aria-hidden />
      </ActionIcon>
    ) : (
      <Button size="xs" variant="default" fullWidth leftSection={<IconUser size={16} aria-hidden />} onClick={signIn}>
        Sign in
      </Button>
    );
  }
  if (!account) return null;

  const { email, verified, marketingOptIn } = account;
  const leave = (then: () => void) => () => {
    setIsOpen(false);
    then();
  };
  return (
    <Popover opened={isOpen} onChange={setIsOpen} position={folded ? 'right-end' : 'top-start'} width={288} radius="md" offset={6} trapFocus returnFocus>
      <Popover.Target>
        <button ref={target} type="button" className={classes.account} data-folded={folded || undefined} title={email} onClick={() => setIsOpen(!isOpen)}>
          <span className={classes.avatar} data-unconfirmed={!verified || undefined} aria-hidden>
            {email.slice(0, 1).toUpperCase()}
          </span>
          <span className={classes.email}>{email}</span>
          {!folded && <IconChevronUp size={16} aria-hidden />}
        </button>
      </Popover.Target>
      <Popover.Dropdown className={`${classes.panel} ${glass.raised}`}>
        <div>
          <strong className={classes.name}>{email}</strong>
          {verified ? (
            <p className={classes.quiet}>Email confirmed</p>
          ) : (
            <button type="button" className={classes.link} onClick={leave(() => open('sent'))}>
              Email not confirmed. Confirm now
            </button>
          )}
        </div>
        <Downloads />
        <div className={classes.news}>
          <Checkbox
            label="News from Eight Mile"
            checked={marketingOptIn}
            onChange={event => void putPreferences({ marketingOptIn: event.currentTarget.checked })}
          />
          <a className={classes.link} href={eightmileUrl('account')} target="_blank" rel="noopener">
            What we build
          </a>
        </div>
        <div className={classes.foot}>
          <Button size="xs" variant="default" onClick={leave(() => void signOut())}>
            Sign out
          </Button>
          <Button size="xs" variant="subtle" color="negative" onClick={leave(() => open('delete', { waiting: null }))}>
            Delete account
          </Button>
        </div>
      </Popover.Dropdown>
    </Popover>
  );
};

export default AccountMenu;
