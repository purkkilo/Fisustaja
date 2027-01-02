import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sweetalert2", () => ({
  default: { fire: vi.fn(async () => ({ isConfirmed: true })) },
}));
vi.mock("@/i18n", () => ({ t: (key) => key }));

import Swal from "sweetalert2";
import { confirm } from "./alerts";

beforeEach(() => {
  vi.stubGlobal("document", { querySelector: () => null });
  vi.stubGlobal("localStorage", { getItem: () => null });
});
afterEach(() => vi.unstubAllGlobals());

describe("confirm", () => {
  it("shows the title and the message as text, never as HTML", async () => {
    const name = "<img src=x onerror=alert(1)>";
    await confirm(name, name, "warning");
    const options = Swal.fire.mock.lastCall[0];
    expect(options).toMatchObject({ titleText: name, text: name });
    for (const html of ["title", "html", "footer"]) {
      expect(options).not.toHaveProperty(html);
    }
  });
});
