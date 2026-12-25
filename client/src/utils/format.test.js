import { afterEach, describe, expect, it } from "vitest";
import {
  formatDate,
  formatDateTime,
  formatNumber,
  minSizeText,
} from "./format";
import { language } from "./language";

const spaces = (text) => text.replace(/\s/g, " ");

describe("dates and numbers", () => {
  afterEach(() => (language.value = "fi-FI"));
  const day = new Date(2026, 11, 24, 8, 5);

  it("are written in Finnish", () => {
    expect(formatDate(day)).toBe("24.12.2026");
    expect(formatDateTime(day)).toBe("24.12.2026 8.05");
    expect(spaces(formatNumber(15425))).toBe("15 425");
    expect(formatNumber(undefined)).toBe("0");
  });

  it("follow the app's language", () => {
    language.value = "en-GB";
    expect(formatDate(day)).toBe("24/12/2026");
    expect(formatNumber(15425)).toBe("15,425");
  });
});

describe("minSizeText", () => {
  it("says nothing when there is no minimum size", () => {
    expect(minSizeText("0")).toBe("");
    expect(minSizeText("")).toBe("");
    expect(minSizeText("42")).toBe("42 cm");
  });
});
