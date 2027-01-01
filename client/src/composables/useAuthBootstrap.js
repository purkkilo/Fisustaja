import UserService from "@/services/UserService";
import { useMainStore } from "@/store";
import { freshOrKept } from "@/utils/copies";
import { logoutWaits, rememberedUser } from "@/utils/rememberedUser";

/** @returns {Promise<object | null>} who is logged in */
async function askServer() {
  if (logoutWaits()) {
    await UserService.logoutUser();
    return null;
  }
  const res = await UserService.getMe();
  return (res?.success && res.user) || null;
}

/** Without a connection: the one who was logged in on this device. */
const readKept = async () => (logoutWaits() ? null : rememberedUser());

let bootstrapPromise = null;

/** Resolve the session once from HttpOnly cookies (/me, with refresh via interceptor). */
export function bootstrapAuth() {
  const store = useMainStore();
  if (store.authChecked) {
    return Promise.resolve(store.logged_in);
  }
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      try {
        const user = await freshOrKept(askServer, readKept);
        if (user) store.setSession(user);
        else store.clearSession();
      } catch {
        store.clearSession();
      } finally {
        store.authChecked = true;
      }
      return store.logged_in;
    })();
  }
  return bootstrapPromise;
}
