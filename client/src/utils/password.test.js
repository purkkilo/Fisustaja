import { describe, expect, it } from "vitest";
import { accountError, emailErrors, passwordErrors } from "./password";

describe("passwordErrors", () => {
  const good = { password: "long enough", again: "long enough" };

  it("accepts a long enough password typed the same twice", () => {
    expect(passwordErrors(good)).toEqual([]);
    expect(passwordErrors({ ...good, current: "old" })).toEqual([]);
  });

  it("tells what is wrong", () => {
    expect(passwordErrors({ ...good, current: "" })).toEqual([
      "errors.missing-current-password",
    ]);
    expect(passwordErrors({ password: "", again: "" })).toEqual([
      "errors.missing-password",
    ]);
    expect(passwordErrors({ password: "1234567", again: "1234567" })).toEqual([
      "errors.password-too-short",
    ]);
    expect(passwordErrors({ ...good, again: "long enougj" })).toEqual([
      "notification.passwords-not-matching",
    ]);
  });
});

describe("emailErrors and accountError", () => {
  it("asks for an address and the password", () => {
    expect(emailErrors({ email: " ", current: "" })).toEqual([
      "errors.missing-email",
      "errors.missing-current-password",
    ]);
    expect(emailErrors({ email: "anna", current: "x" })).toEqual([
      "errors.invalid-email",
    ]);
    expect(emailErrors({ email: " a@example.com ", current: "x" })).toEqual([]);
  });

  it("tells why the server refused", () => {
    const refused = (status, code) =>
      accountError({ response: { status, data: { code } } });
    expect(accountError(new Error("Network"))).toBe("errors.network");
    expect(refused(429)).toBe("errors.too-many-attempts");
    expect(refused(409, "email-used")).toBe("errors.email-used");
    expect(refused(409, "name-used")).toBe("errors.name-used");
    expect(refused(400, "wrong-password")).toBe("errors.wrong-password");
    expect(refused(500)).toBe("errors.something-wrong");
  });
});
