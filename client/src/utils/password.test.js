import { describe, expect, it } from "vitest";
import { passwordErrors } from "./password";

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
