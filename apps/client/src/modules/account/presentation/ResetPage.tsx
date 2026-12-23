'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Alert } from '@mantine/core';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { useResetPasswordMutation } from '../infrastructure/accountApi';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { AccountForm, NewPasswordField, Refusal, Submit } from './AccountFields';
import { BackToEditor, Heading, StandalonePage, tokenInAddress, Words } from './StandalonePage';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the link in the password email opens. */
const ResetPage = () => {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [differs, setDiffers] = useState(false);
  const [reset, { isLoading, isSuccess, error }] = useResetPasswordMutation();

  const save = () => {
    setDiffers(password !== again);
    if (password === again) void reset({ token: tokenInAddress(), password });
  };

  return (
    <StandalonePage>
      <Heading>Choose a new password</Heading>
      {isSuccess ? (
        <>
          <Words>Your password is changed and you are signed in.</Words>
          <BackToEditor />
        </>
      ) : (
        <AccountForm onSend={save}>
          <NewPasswordField label="New password" value={password} onChange={setPassword} />
          <NewPasswordField label="Confirm password" isAgain value={again} onChange={setAgain} />
          {differs ? (
            <Alert color="negative" role="alert">
              Those passwords do not match. Type them again.
            </Alert>
          ) : (
            <Refusal error={error} />
          )}
          <Submit busy={isLoading}>Save password</Submit>
        </AccountForm>
      )}
    </StandalonePage>
  );
};

export default ResetPage;
