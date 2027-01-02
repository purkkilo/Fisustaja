import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useMainStore } from "@/store";
import UserService from "@/services/UserService";
import { fakeStorage } from "@/utils/fakeStorage";
import {
  rememberedUser,
  rememberUser,
  setLogoutWaits,
} from "@/utils/rememberedUser";

vi.mock("@/services/UserService", () => ({
  default: { getMe: vi.fn(), logoutUser: vi.fn() },
}));

const user = { _id: "u1", name: "Kippari", is_admin: false };
const noConnection = new Error("Network Error");
const loggedOut = Object.assign(new Error(), { response: { status: 401 } });

describe("opening the app", () => {
  let bootstrapAuth, store;

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.stubGlobal("localStorage", fakeStorage());
    setActivePinia(createPinia());
    store = useMainStore();
    vi.resetModules(); // the login is checked once per page load
    vi.doMock("@/store", () => ({ useMainStore }));
    vi.doMock("@/services/UserService", () => ({ default: UserService }));
    ({ bootstrapAuth } = await import("./useAuthBootstrap"));
  });

  it("without a connection the device knows who was logged in", async () => {
    rememberUser(user);
    UserService.getMe.mockRejectedValue(noConnection);
    expect(await bootstrapAuth()).toBe(true);
    expect(store.user).toMatchObject(user);
  });

  it("nobody is logged in when the server says so", async () => {
    rememberUser(user);
    UserService.getMe.mockRejectedValue(loggedOut);
    expect(await bootstrapAuth()).toBe(false);
    expect(rememberedUser()).toBeNull();
  });

  it("without a connection a new device has nobody", async () => {
    UserService.getMe.mockRejectedValue(noConnection);
    expect(await bootstrapAuth()).toBe(false);
  });

  it("a page for everyone asks only where somebody has logged in", async () => {
    UserService.getMe.mockResolvedValue({ success: true, user });
    expect(await bootstrapAuth({ needed: false })).toBe(false);
    expect(UserService.getMe).not.toHaveBeenCalled();
    // then a page that needs it: the login's cookies may be there after all
    expect(await bootstrapAuth()).toBe(true);
    expect(UserService.getMe).toHaveBeenCalledTimes(1);
  });

  it("a page for everyone knows who has logged in on the device", async () => {
    rememberUser(user);
    UserService.getMe.mockResolvedValue({ success: true, user });
    expect(await bootstrapAuth({ needed: false })).toBe(true);
    expect(store.user).toMatchObject(user);
  });

  it("a logout that didn't reach the server is done first", async () => {
    rememberUser(user);
    setLogoutWaits(true);
    expect(await bootstrapAuth()).toBe(false);
    expect(UserService.logoutUser).toHaveBeenCalled();
    expect(UserService.getMe).not.toHaveBeenCalled();
  });
});
