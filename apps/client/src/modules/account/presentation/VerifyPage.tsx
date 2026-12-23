'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { apiError } from '../../../store/baseQuery';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { useVerifyEmailMutation } from '../infrastructure/accountApi';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { BackToEditor, Heading, StandalonePage, tokenInAddress, Words } from './StandalonePage';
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
        <Heading>Email confirmed</Heading>
        <Words>Your account is ready. Go back to the editor to download your PDF.</Words>
        <BackToEditor />
      </StandalonePage>
    );
  if (isMissing || error)
    return (
      <StandalonePage>
        <Heading>That link did not work</Heading>
        <Words>{isMissing ? 'That link is missing its confirmation code. Open it from the email again.' : apiError(error)?.message}</Words>
        <BackToEditor />
      </StandalonePage>
    );
  return (
    <StandalonePage>
      <Words>
        <span role="status">Confirming your email…</span>
      </Words>
    </StandalonePage>
  );
};

export default VerifyPage;
