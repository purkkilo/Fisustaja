// Who is logged in on this device: the app opens for them also when the
// server can't be asked. The login itself is in HttpOnly cookies, and the
// server checks it on every request.
const USER = "fisustaja-user";
// logged out without a connection: the cookies are still to be removed
const LOGOUT = "fisustaja-logout";

function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || "null");
  } catch {
    return null;
  }
}
function write(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    // no storage: works as long as there is a connection
  }
}

export const rememberedUser = () => read(USER);
export const rememberUser = (user) => write(USER, user);
export const logoutWaits = () => !!read(LOGOUT);
export const setLogoutWaits = (waits) => write(LOGOUT, waits);
