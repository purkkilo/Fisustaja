import { describe, expect, it } from "vitest";
import { sourceLink, sourceOf } from "./source";

describe("sourceLink", () => {
  it("names the site and what the file is", () => {
    expect(sourceLink(" https://www.example.com/2014/Tulokset.PDF ")).toEqual({
      href: "https://www.example.com/2014/Tulokset.PDF",
      site: "example.com",
      kind: "PDF",
    });
    expect(sourceLink("http://kisat.example.com/a.png?v=2").kind).toBe("image");
    expect(sourceLink("https://example.com/a.xlsx").kind).toBe("table");
    expect(sourceLink("https://example.com/tulokset/").kind).toBe("");
  });

  it("is only for web pages", () => {
    for (const address of [
      undefined,
      null,
      "",
      "tulokset.pdf",
      "example.com/tulokset.pdf",
      "javascript:alert(1)",
      "data:text/html,hei",
    ])
      expect(sourceLink(address)).toBeNull();
  });
});

it("sourceOf gives both fields", () => {
  expect(sourceOf({ name: "Kisa", source_note: "Vain osa" })).toEqual({
    source_url: "",
    source_note: "Vain osa",
  });
  expect(sourceOf(null)).toEqual({ source_url: "", source_note: "" });
});
