'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PASSWORD_MIN_CHARS } from '@pdf-editor/contracts';
import { useState, type FormEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { apiError } from '../../../store/baseQuery';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { useResetPasswordMutation } from '../infrastructure/accountApi';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { BackToEditor, StandalonePage, tokenInAddress } from './StandalonePage';
////////////////////////////////////////////////////////////////////////////////////////??

const NewPassword = ({ label, value, onChange }: { label: string; value: string; onChange: (password: string) => void }) => (
  <label>
    {label}
    <input type="password" autoComplete="new-password" required minLength={PASSWORD_MIN_CHARS} value={value} onChange={event => onChange(event.target.value)} />
  </label>
);

/** What the link in the password email opens. */
const ResetPage = () => {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [differs, setDiffers] = useState(false);
  const [reset, { isLoading, isSuccess, error }] = useResetPasswordMutation();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setDiffers(password !== again);
    if (password === again) void reset({ token: tokenInAddress(), password });
  };

  return (
    <StandalonePage>
      <h1>Choose a new password</h1>
      {isSuccess ? (
        <>
          <p>Your password is changed and you are signed in.</p>
          <BackToEditor />
        </>
      ) : (
        <form onSubmit={onSubmit} className="auth-form">
          <NewPassword label="New password" value={password} onChange={setPassword} />
          <span className="hint">At least {PASSWORD_MIN_CHARS} characters.</span>
          <NewPassword label="Confirm password" value={again} onChange={setAgain} />
          {differs && <p className="auth-error">Those passwords do not match. Type them again.</p>}
          {!differs && error && <p className="auth-error">{apiError(error)?.message}</p>}
          <button className="btn primary block" type="submit" disabled={isLoading}>
            {isLoading ? 'Saving…' : 'Save password'}
          </button>
        </form>
      )}
    </StandalonePage>
  );
};

export default ResetPage;
