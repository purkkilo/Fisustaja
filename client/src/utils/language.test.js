import { describe, expect, it } from "vitest";
import { openingLanguage } from "./language";

describe("openingLanguage", () => {
  it("is Finnish until another language is picked", () => {
    expect(openingLanguage({})).toBe("fi");
    expect(openingLanguage({ lang: "fi" })).toBe("fi");
    expect(openingLanguage({ lang: "en", langPicked: true })).toBe("en");
    expect(openingLanguage({ lang: "fi", langPicked: true })).toBe("fi");
  });

  it("doesn't count the English that was saved without asking", () => {
    expect(openingLanguage({ isDark: false, lang: "en" })).toBe("fi");
  });
});
