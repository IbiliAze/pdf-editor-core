////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EMAIL_AGAIN_MINUTES, LEGAL_PAGES, PASSWORD_MIN_CHARS, RESET_LINK_MINUTES, VERIFY_LINK_HOURS } from '@pdf-editor/contracts';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { apiError } from '../../../store/baseQuery';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { startWaiting, useAccountDialog, type AccountView } from '../application/accountDialog';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import {
  useDeleteAccountMutation,
  useForgotPasswordMutation,
  useResendVerificationMutation,
  useSignInMutation,
  useSignUpMutation,
} from '../infrastructure/accountApi';
import { signUpSource } from '../infrastructure/sourceStorage';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useStanding } from '../application/useStanding';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

const TITLES: Record<AccountView, string> = {
  signin: 'Sign in',
  signup: 'Create an account',
  sent: 'Check your email',
  forgot: 'Reset your password',
  'forgot-sent': 'Check your email',
  delete: 'Delete your account',
  deleted: 'Account deleted',
};

/** How often the page asks whether the link in the email has been followed. */
const POLL_MS = 5_000;

const open = (view: AccountView, more?: Parameters<ReturnType<typeof useAccountDialog.getState>['open']>[1]) => useAccountDialog.getState().open(view, more);

const Refusal = ({ error }: { error: unknown }) =>
  error ? <p className="auth-error">{apiError(error)?.message ?? 'Something went wrong. Try again in a moment.'}</p> : null;

const EmailField = ({ value, onChange }: { value: string; onChange: (email: string) => void }) => (
  <label>
    Email
    <input type="email" autoComplete="email" required value={value} onChange={event => onChange(event.target.value)} />
  </label>
);

const Submit = ({ busy, tone = 'primary', children }: { busy: boolean; tone?: 'primary' | 'danger'; children: string }) => (
  <button className={`btn ${tone} block`} type="submit" disabled={busy}>
    {busy ? 'Working…' : children}
  </button>
);

const submitting = (work: () => void) => (event: FormEvent) => {
  event.preventDefault();
  work();
};

const SignUp = () => {
  const [email, setEmail] = useState(useAccountDialog.getState().email);
  const [password, setPassword] = useState('');
  const [marketingOptIn, setNews] = useState(false);
  const [signUp, { isLoading, error }] = useSignUpMutation();
  const send = async () => {
    const answer = await signUp({ email, password, marketingOptIn, source: signUpSource() });
    if (!answer.error) open('sent', { email: email.trim() });
  };
  return (
    <form onSubmit={submitting(() => void send())} className="auth-form">
      <EmailField value={email} onChange={setEmail} />
      <label>
        Password
        <input
          type="password"
          autoComplete="new-password"
          required
          minLength={PASSWORD_MIN_CHARS}
          value={password}
          onChange={event => setPassword(event.target.value)}
        />
        <span className="hint">At least {PASSWORD_MIN_CHARS} characters.</span>
      </label>
      <label className="auth-check">
        <input type="checkbox" checked={marketingOptIn} onChange={event => setNews(event.target.checked)} />
        <span>Send me occasional news from Eight Mile about websites and web apps. Unsubscribe any time.</span>
      </label>
      <Refusal error={error} />
      <Submit busy={isLoading}>Create account</Submit>
    </form>
  );
};

const SignIn = () => {
  const [email, setEmail] = useState(useAccountDialog.getState().email);
  const [password, setPassword] = useState('');
  const [signIn, { isLoading, error }] = useSignInMutation();
  const send = async () => {
    const { data } = await signIn({ email, password });
    if (!data) return;
    if (data.user.verified) await startWaiting();
    else open('sent', { email: data.user.email });
  };
  return (
    <form onSubmit={submitting(() => void send())} className="auth-form">
      <EmailField value={email} onChange={setEmail} />
      <label>
        Password
        <input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
      </label>
      <Refusal error={error} />
      <Submit busy={isLoading}>Sign in</Submit>
    </form>
  );
};

/** Waits for the link in the email. Followed in this browser it signs the person in, and what was waiting starts by itself. */
const Sent = () => {
  const typed = useAccountDialog(s => s.email);
  const isWaiting = useAccountDialog(s => s.waiting !== null);
  const { standing, account, ask } = useStanding({ pollingInterval: POLL_MS });
  const [resend, { isLoading, isSuccess, error }] = useResendVerificationMutation();
  const email = account?.email || typed;

  useEffect(() => {
    window.addEventListener('focus', ask);
    return () => window.removeEventListener('focus', ask);
  }, [ask]);

  useEffect(() => {
    if (standing === 'confirmed') void startWaiting();
  }, [standing]);

  return (
    <div className="auth-sent">
      <p>
        We sent a confirmation link to <strong>{email || 'your inbox'}</strong>. Open it in this browser and{' '}
        {isWaiting ? 'your download starts by itself' : 'your account is ready'}. It works for {VERIFY_LINK_HOURS} hours.
      </p>
      <p className="hint">This page checks for you every few seconds. If you opened the link on another device, sign in here.</p>
      <Refusal error={error} />
      <div className="auth-actions">
        <button className="btn" disabled={isLoading || isSuccess} onClick={() => void resend(email ? { email } : {})}>
          {isSuccess ? 'Sent again' : 'Resend email'}
        </button>
        <button className="btn" onClick={() => open('signin')}>
          Sign in
        </button>
      </div>
      {isSuccess && <p className="hint">The same email goes out at most once every {EMAIL_AGAIN_MINUTES} minutes. Look in your spam folder too.</p>}
    </div>
  );
};

const Forgot = () => {
  const [email, setEmail] = useState(useAccountDialog.getState().email);
  const [forgot, { isLoading, error }] = useForgotPasswordMutation();
  const send = async () => {
    const answer = await forgot({ email });
    if (!answer.error) open('forgot-sent', { email: email.trim() });
  };
  return (
    <form onSubmit={submitting(() => void send())} className="auth-form">
      <EmailField value={email} onChange={setEmail} />
      <Refusal error={error} />
      <Submit busy={isLoading}>Send reset link</Submit>
    </form>
  );
};

const ForgotSent = () => (
  <p>
    If an account exists for <strong>{useAccountDialog(s => s.email)}</strong>, a reset link is on its way. The link works for {RESET_LINK_MINUTES} minutes.
  </p>
);

const DeleteAccount = () => {
  const { account } = useStanding();
  const [password, setPassword] = useState('');
  const [deleteAccount, { isLoading, error }] = useDeleteAccountMutation();
  const send = async () => {
    const answer = await deleteAccount({ password });
    if (!answer.error) open('deleted', { waiting: null });
  };
  return (
    <form onSubmit={submitting(() => void send())} className="auth-form">
      <div className="auth-warning">
        <p>
          <strong>This cannot be undone.</strong> The account for <strong>{account?.email}</strong> and the record of every download made with it are removed
          from the server.
        </p>
        <p>Anything open in the editor stays open. Your PDFs were never uploaded, so there is nothing of them to delete.</p>
      </div>
      <label>
        Password
        <input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} />
        <span className="hint">Enter your password to confirm.</span>
      </label>
      <Refusal error={error} />
      <Submit busy={isLoading} tone="danger">
        Delete my account
      </Submit>
    </form>
  );
};

const Deleted = () => (
  <div className="auth-sent">
    <p>Your account and your download history have been deleted.</p>
    <p className="hint">You can keep editing. Downloading again needs a new account.</p>
    <button className="btn primary block" onClick={useAccountDialog.getState().close}>
      Done
    </button>
  </div>
);

const VIEWS: Record<AccountView, () => ReactNode> = {
  signin: SignIn,
  signup: SignUp,
  sent: Sent,
  forgot: Forgot,
  'forgot-sent': ForgotSent,
  delete: DeleteAccount,
  deleted: Deleted,
};

/** Where else each view leads. */
const WAYS: Partial<Record<AccountView, [label: string, to: AccountView | null][]>> = {
  signin: [
    ['Create an account', 'signup'],
    ['Forgot password?', 'forgot'],
  ],
  signup: [['I already have an account', 'signin']],
  forgot: [['Back to sign in', 'signin']],
  'forgot-sent': [['Back to sign in', 'signin']],
  delete: [['Keep my account', null]],
};

const AccountDialog = () => {
  const view = useAccountDialog(s => s.view);
  const isWaiting = useAccountDialog(s => s.waiting !== null);
  const close = useAccountDialog(s => s.close);
  if (!view) return null;
  const View = VIEWS[view];
  return (
    <Modal title={TITLES[view]} onClose={close}>
      {isWaiting && view !== 'sent' && (
        <p className="modal-lead">
          Creating an account unlocks downloads. Your PDF never leaves this browser. We store your email address, a hash of your password, your news preference,
          where you signed up from, dates and times, and the file name, page count and size of each download.
        </p>
      )}
      <View key={view} />
      <div className="auth-switch">
        {WAYS[view]?.map(([label, to]) => (
          <button key={label} className="linkish" onClick={() => (to ? open(to) : close())}>
            {label}
          </button>
        ))}
      </div>
      {/* In a new tab, so that reading them never loses the open document. */}
      <p className="auth-legal">
        {view === 'signup' && <span>By creating an account you agree to the terms.</span>}
        {LEGAL_PAGES.map(({ path, label }) => (
          <a key={path} href={path} target="_blank" rel="noopener">
            {label}
          </a>
        ))}
      </p>
    </Modal>
  );
};

export default AccountDialog;
