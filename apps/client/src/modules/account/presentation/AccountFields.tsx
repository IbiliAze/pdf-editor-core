////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Alert, Button, PasswordInput, TextInput } from '@mantine/core';
import type { FormEvent, ReactNode } from 'react';
import { PASSWORD_MIN_CHARS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { apiError } from '../../../store/baseQuery';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Account.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** A form of the account: its fields under each other, and its one button. */
export const AccountForm = ({ onSend, children }: { onSend: () => void; children: ReactNode }) => (
  <form
    className={classes.form}
    onSubmit={(event: FormEvent) => {
      event.preventDefault();
      onSend();
    }}
  >
    {children}
  </form>
);

/** Why the server refused, in its own words. */
export const Refusal = ({ error }: { error: unknown }) =>
  error ? (
    <Alert color="negative" role="alert">
      {apiError(error)?.message ?? 'Something went wrong. Try again in a moment.'}
    </Alert>
  ) : null;

export const EmailField = ({ value, onChange }: { value: string; onChange: (email: string) => void }) => (
  <TextInput
    label="Email"
    type="email"
    autoComplete="email"
    withAsterisk={false}
    required
    data-autofocus
    value={value}
    onChange={event => onChange(event.currentTarget.value)}
  />
);

/** The password somebody has. */
export const PasswordField = ({ hint, value, onChange }: { hint?: string; value: string; onChange: (password: string) => void }) => (
  <PasswordInput
    label="Password"
    description={hint}
    autoComplete="current-password"
    withAsterisk={false}
    required
    data-autofocus
    value={value}
    onChange={event => onChange(event.currentTarget.value)}
  />
);

/** One that is being chosen. */
export const NewPasswordField = ({
  label = 'Password',
  isAgain = false,
  value,
  onChange,
}: {
  label?: string;
  isAgain?: boolean;
  value: string;
  onChange: (password: string) => void;
}) => (
  <PasswordInput
    label={label}
    description={isAgain ? undefined : `At least ${PASSWORD_MIN_CHARS} characters.`}
    autoComplete="new-password"
    withAsterisk={false}
    required
    minLength={PASSWORD_MIN_CHARS}
    value={value}
    onChange={event => onChange(event.currentTarget.value)}
  />
);

export const Submit = ({ busy, color, children }: { busy: boolean; color?: 'negative'; children: string }) => (
  <Button type="submit" fullWidth color={color} loading={busy}>
    {children}
  </Button>
);
