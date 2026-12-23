////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Alert, Button, Checkbox } from '@mantine/core';
import { EMAIL_AGAIN_MINUTES, LEGAL_PAGES, RESET_LINK_MINUTES, VERIFY_LINK_HOURS } from '@pdf-editor/contracts';
import { useEffect, useState, type ReactNode } from 'react';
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
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Account.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { AccountForm, EmailField, NewPasswordField, PasswordField, Refusal, Submit } from './AccountFields';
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

const SignUp = () => {
  const [email, setEmail] = useState(useAccountDialog.getState().email);
  const [password, setPassword] = useState('');
  const [marketingOptIn, setNews] = useState(false);
  const [signUp, { isLoading, error }] = useSignUpMutation();
  const send = async () => {
    const answer = await signUp({ email, password, marketingOptIn, source: signUpSource() });
    if (!answer.error) open('sent', { email: email.trim(), sentAt: Date.now() });
  };
  return (
    <AccountForm onSend={() => void send()}>
      <EmailField value={email} onChange={setEmail} />
      <NewPasswordField value={password} onChange={setPassword} />
      <Checkbox
        label="Send me occasional news from Eight Mile about websites and web apps. Unsubscribe any time."
        checked={marketingOptIn}
        onChange={event => setNews(event.currentTarget.checked)}
      />
      <Refusal error={error} />
      <Submit busy={isLoading}>Create account</Submit>
    </AccountForm>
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
    <AccountForm onSend={() => void send()}>
      <EmailField value={email} onChange={setEmail} />
      <PasswordField value={password} onChange={setPassword} />
      <Refusal error={error} />
      <Submit busy={isLoading}>Sign in</Submit>
    </AccountForm>
  );
};

/** How long until the email can go out again, counted down. The server keeps the same time, and says nothing about it. */
const useSecondsToWait = (): number => {
  const sentAt = useAccountDialog(s => s.sentAt);
  const [now, setNow] = useState(Date.now);
  const left = sentAt === null ? 0 : Math.max(0, Math.ceil((sentAt + EMAIL_AGAIN_MINUTES * 60_000 - now) / 1000));
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sentAt]);
  return left;
};

const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Waits for the link in the email. Followed in this browser it signs the person in, and what was waiting starts by itself. */
const Sent = () => {
  const typed = useAccountDialog(s => s.email);
  const isWaiting = useAccountDialog(s => s.waiting !== null);
  const { standing, account, ask } = useStanding({ pollingInterval: POLL_MS });
  const [resend, { isLoading, isSuccess, error }] = useResendVerificationMutation();
  const wait = useSecondsToWait();
  const email = account?.email || typed;

  useEffect(() => {
    window.addEventListener('focus', ask);
    return () => window.removeEventListener('focus', ask);
  }, [ask]);

  useEffect(() => {
    if (standing === 'confirmed') void startWaiting();
  }, [standing]);

  const again = async () => {
    const answer = await resend(email ? { email } : {});
    // Whoever has moved on, or closed the dialog, is left where they are.
    if (!answer.error) useAccountDialog.setState({ sentAt: Date.now() });
  };

  return (
    <>
      <p className={classes.words}>
        We sent a confirmation link to <strong>{email || 'your inbox'}</strong>. Open it in this browser and{' '}
        {isWaiting ? 'your download starts by itself' : 'your account is ready'}. It works for {VERIFY_LINK_HOURS} hours.
      </p>
      <p className={classes.quiet}>This page checks for you every few seconds. If you opened the link on another device, sign in here.</p>
      <Refusal error={error} />
      <div className={classes.pair}>
        <Button variant="default" disabled={wait > 0} loading={isLoading} onClick={() => void again()}>
          {wait > 0 ? `Send again in ${clock(wait)}` : 'Send the email again'}
        </Button>
        <Button variant="default" onClick={() => open('signin')}>
          Sign in
        </Button>
      </div>
      {isSuccess && (
        <p role="status" className={classes.quiet}>
          Sent. The same email goes out at most once every {EMAIL_AGAIN_MINUTES} minutes. Look in your spam folder too.
        </p>
      )}
    </>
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
    <AccountForm onSend={() => void send()}>
      <EmailField value={email} onChange={setEmail} />
      <Refusal error={error} />
      <Submit busy={isLoading}>Send reset link</Submit>
    </AccountForm>
  );
};

const ForgotSent = () => (
  <p className={classes.words}>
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
    <AccountForm onSend={() => void send()}>
      <Alert color="negative" title="This cannot be undone">
        The account for <strong>{account?.email}</strong> and the record of every download made with it are removed from the server.
      </Alert>
      <p className={classes.quiet}>Anything open in the editor stays open. Your PDFs were never uploaded, so there is nothing of them to delete.</p>
      <PasswordField hint="Enter your password to confirm." value={password} onChange={setPassword} />
      <Refusal error={error} />
      <Submit busy={isLoading} color="negative">
        Delete my account
      </Submit>
    </AccountForm>
  );
};

const Deleted = () => (
  <>
    <p className={classes.words}>Your account and your download history have been deleted.</p>
    <p className={classes.quiet}>You can keep editing. Downloading again needs a new account.</p>
    <Button fullWidth onClick={useAccountDialog.getState().close}>
      Done
    </Button>
  </>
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
  const ways = WAYS[view];
  return (
    <Modal title={TITLES[view]} onClose={close}>
      {isWaiting && view !== 'sent' && (
        <p className={classes.quiet}>
          Creating an account unlocks downloads. Your PDF never leaves this browser. We store your email address, a hash of your password, your news preference,
          where you signed up from, dates and times, and the file name, page count and size of each download.
        </p>
      )}
      <View key={view} />
      {ways && (
        <div className={classes.ways}>
          {ways.map(([label, to]) => (
            <button key={label} type="button" className={classes.way} onClick={() => (to ? open(to) : close())}>
              {label}
            </button>
          ))}
        </div>
      )}
      {/* In a new tab, so that reading them never loses the open document. */}
      <p className={classes.legal}>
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
