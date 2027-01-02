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

/**
 * Resolve the session once from HttpOnly cookies (/me, with refresh via interceptor).
 * @param {{ needed?: boolean }} options false: the page is the same without a
 *   login. Then only a device where somebody has logged in asks the server,
 *   and the others when they come to a page that needs it.
 */
export function bootstrapAuth({ needed = true } = {}) {
  const store = useMainStore();
  if (store.authChecked) {
    return Promise.resolve(store.logged_in);
  }
  if (!needed && !rememberedUser() && !logoutWaits()) {
    return Promise.resolve(false);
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
