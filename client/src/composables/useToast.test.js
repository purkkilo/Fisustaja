import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { errorKey, looksLikeError, toast, useToast } from "./useToast";

describe("useToast", () => {
  const { state, hideToast } = useToast();

  it("shows success and error toasts", async () => {
    toast.success("notification.updated");
    await nextTick();
    expect(state.open).toBe(true);
    expect(state.type).toBe("success");
    expect(state.text).toBe("notification.updated");

    toast.error("weighing-page.save-failed");
    await nextTick();
    expect(state.type).toBe("error");
    expect(state.timeout).toBeGreaterThan(2800);
    hideToast();
    expect(state.open).toBe(false);
  });

  it("carries params and an action", async () => {
    const onClick = vi.fn();
    toast.success("weighing-page.saved-boat", {
      params: { n: 7 },
      action: { text: "undo", onClick },
    });
    await nextTick();
    expect(state.params).toEqual({ n: 7 });
    expect(state.action.onClick).toBe(onClick);
  });

  it("guesses the type from the key", () => {
    expect(looksLikeError("errors.in-saving")).toBe(true);
    expect(looksLikeError("notification.copying-failed")).toBe(true);
    expect(looksLikeError("notification.updated")).toBe(false);
  });

  it("maps a failed request to a message key", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(errorKey(new Error("Network Error"))).toBe("errors.network");
    expect(errorKey({ response: { status: 500 } }, "errors.load-failed")).toBe(
      "errors.load-failed",
    );
  });
});
