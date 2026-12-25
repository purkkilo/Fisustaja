import { describe, expect, it } from "vitest";
import { tabTitle } from "./usePageTitle";

describe("tabTitle", () => {
  it("tells the page and what it is about", () => {
    expect(tabTitle("Punnitus", "Kesäkisa")).toBe(
      "Punnitus · Kesäkisa · Fisustaja",
    );
    expect(tabTitle("Etusivu", "")).toBe("Etusivu · Fisustaja");
    expect(tabTitle("", "")).toBe("Fisustaja");
  });
});
