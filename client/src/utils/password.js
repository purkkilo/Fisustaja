/** The server refuses shorter ones (routes/api/users.js). */
export const MIN_PASSWORD_LENGTH = 8;

/**
 * What is wrong with a new password, as translation keys.
 * @param {{ current?: string, password: string, again: string }} typed
 *   `current` is left undefined when it isn't asked
 */
export function passwordErrors({ current, password, again }) {
  const errors = [];
  if (current === "") errors.push("errors.missing-current-password");
  if (!password) errors.push("errors.missing-password");
  else if (password.length < MIN_PASSWORD_LENGTH)
    errors.push("errors.password-too-short");
  else if (password !== again)
    errors.push("notification.passwords-not-matching");
  return errors;
}
