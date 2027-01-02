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

/** What is wrong with a new email, as translation keys. */
export function emailErrors({ email, current }) {
  const errors = [];
  if (!email.trim()) errors.push("errors.missing-email");
  // the same check as on the server
  else if (!/^[^\s@]+@[^\s@]+$/.test(email.trim()))
    errors.push("errors.invalid-email");
  if (!current) errors.push("errors.missing-current-password");
  return errors;
}

/** Why the server refused a new account, or a change to one. */
export function accountError(err) {
  if (!err.response) return "errors.network";
  if (err.response.status === 429) return "errors.too-many-attempts";
  return (
    {
      "wrong-password": "errors.wrong-password",
      "password-too-short": "errors.password-too-short",
      "email-used": "errors.email-used",
      "name-used": "errors.name-used",
      "invalid-email": "errors.invalid-email",
    }[err.response.data?.code] ?? "errors.something-wrong"
  );
}
