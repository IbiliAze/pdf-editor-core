////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { eightmileUrl } from '@pdf-editor/contracts';
import { useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useAccountDialog } from '../application/accountDialog';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { pagesLabel, sizeLabel } from '../domain/downloadLine';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { useListDownloadsQuery, usePutPreferencesMutation, useSignOutMutation } from '../infrastructure/accountApi';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useStanding } from '../application/useStanding';
////////////////////////////////////////////////////////////////////////////////////////??

const SHOWN = 12;

const Downloads = () => {
  // Asked for on every opening, so a download made on another device is there too.
  const { currentData, isFetching, isError } = useListDownloadsQuery(undefined, { refetchOnMountOrArgChange: true });
  const downloads = currentData?.downloads.slice(0, SHOWN);
  return (
    <div className="account-downloads">
      <h4>Recent downloads</h4>
      {!downloads && isFetching && <p className="hint">Loading…</p>}
      {isError && <p className="hint">Your downloads could not be loaded. Open this menu again to retry.</p>}
      {downloads?.length === 0 && <p className="hint">No downloads yet.</p>}
      {downloads && downloads.length > 0 && (
        <ul>
          {downloads.map(({ id, filename, pageCount, byteSize, createdAt }) => (
            <li key={id}>
              <span className="dl-name" title={filename}>
                {filename}
              </span>
              <span className="hint">
                {pagesLabel(pageCount)} · {sizeLabel(byteSize)} · {new Date(createdAt).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** In the top bar: a way to sign in, or whose account this is and what it holds. */
const AccountMenu = () => {
  const { standing, account } = useStanding();
  const open = useAccountDialog(s => s.open);
  const [isOpen, setIsOpen] = useState(false);
  const [signOut] = useSignOutMutation();
  const [putPreferences] = usePutPreferencesMutation();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setIsOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [isOpen]);

  if (standing === 'none')
    return (
      <button className="btn" onClick={() => open('signin', { waiting: null })}>
        Sign in
      </button>
    );
  if (!account) return null;

  const { email, verified, marketingOptIn } = account;
  return (
    <div className="account" ref={ref}>
      <button className={`btn account-btn${verified ? '' : ' warn'}`} onClick={() => setIsOpen(!isOpen)} title={email} aria-expanded={isOpen}>
        <span className="avatar">{email.slice(0, 1).toUpperCase()}</span>
        <span className="account-email">{email}</span>
      </button>
      {isOpen && (
        <div className="account-menu">
          <div className="account-head">
            <strong>{email}</strong>
            {verified ? (
              <span className="hint">Email confirmed</span>
            ) : (
              <button className="linkish" onClick={() => open('sent')}>
                Email not confirmed. Confirm now
              </button>
            )}
          </div>
          <Downloads />
          <div className="account-news">
            <label className="auth-check">
              <input type="checkbox" checked={marketingOptIn} onChange={event => void putPreferences({ marketingOptIn: event.target.checked })} />
              <span>News from Eight Mile</span>
            </label>
            <a className="hint" href={eightmileUrl('account')} target="_blank" rel="noopener">
              What we build
            </a>
          </div>
          <div className="account-foot">
            <button
              className="btn block"
              onClick={() => {
                setIsOpen(false);
                void signOut();
              }}
            >
              Sign out
            </button>
            <button
              className="linkish danger"
              onClick={() => {
                setIsOpen(false);
                open('delete', { waiting: null });
              }}
            >
              Delete account
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AccountMenu;
