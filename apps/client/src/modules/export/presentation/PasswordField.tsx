////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Checkbox, PasswordInput } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { DownloadFieldProps, ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** A shorter one is as good as none. */
const SHORTEST_PASSWORD = 4;

export const isPasswordReady = ({ password }: ExportOptions): boolean => !password || password.userPassword.length >= SHORTEST_PASSWORD;

const PasswordField = ({ options: { password }, change }: DownloadFieldProps) => (
  <>
    <Checkbox
      label="Protect with a password"
      checked={password !== undefined}
      onChange={event => change({ password: event.currentTarget.checked ? { userPassword: '' } : undefined })}
    />
    {password && (
      <PasswordInput
        label="Password"
        autoComplete="new-password"
        description={`At least ${SHORTEST_PASSWORD} characters. Anyone opening the file will need this. Keep a copy: it cannot be recovered.`}
        value={password.userPassword}
        onChange={event => change({ password: { userPassword: event.currentTarget.value } })}
      />
    )}
  </>
);

export default PasswordField;
