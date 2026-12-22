'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { apiError } from '../../../store/baseQuery';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { useVerifyEmailMutation } from '../infrastructure/accountApi';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { BackToEditor, StandalonePage, tokenInAddress } from './StandalonePage';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the link in the confirmation email opens. */
const VerifyPage = () => {
  const [verify, { isSuccess, error }] = useVerifyEmailMutation();
  const [isMissing, setIsMissing] = useState(false);
  // A link works once, and React runs an effect twice in development.
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const token = tokenInAddress();
    if (token) void verify({ token });
    else setIsMissing(true);
  }, [verify]);

  if (isSuccess)
    return (
      <StandalonePage>
        <h1>Email confirmed</h1>
        <p>Your account is ready. Go back to the editor to download your PDF.</p>
        <BackToEditor />
      </StandalonePage>
    );
  if (isMissing || error)
    return (
      <StandalonePage>
        <h1>That link did not work</h1>
        <p>{isMissing ? 'That link is missing its confirmation code. Open it from the email again.' : apiError(error)?.message}</p>
        <BackToEditor />
      </StandalonePage>
    );
  return (
    <StandalonePage>
      <p>Confirming your email…</p>
    </StandalonePage>
  );
};

export default VerifyPage;
