import axios from "axios";

axios.defaults.withCredentials = true;
// Service URLs are written "api/..." without a leading slash. Resolve them
// from the site root, not from the current page: on /public-results/<id>
// they would otherwise become /public-results/api/... (the app's HTML).
axios.defaults.baseURL = import.meta.env?.BASE_URL || "/";

let refreshPromise = null;

function isAuthUrl(url = "") {
  return (
    url.includes("api/users/login") ||
    url.includes("api/users/refresh") ||
    url.includes("api/users/logout")
  );
}

export function setupAuthInterceptor({ onUnauthorized }) {
  axios.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config;
      if (
        !original ||
        error.response?.status !== 401 ||
        original._retry ||
        isAuthUrl(original.url)
      ) {
        return Promise.reject(error);
      }

      original._retry = true;

      try {
        if (!refreshPromise) {
          refreshPromise = axios.post("api/users/refresh").finally(() => {
            refreshPromise = null;
          });
        }
        await refreshPromise;
      } catch (refreshError) {
        // Only a 401 means the session is over. After a network or server
        // error it may well be valid: the next request tries again.
        if (refreshError.response?.status === 401) onUnauthorized?.();
        return Promise.reject(refreshError);
      }

      try {
        return await axios(original);
      } catch (retryError) {
        // other errors (a taken boat number...) belong to the caller
        if (retryError.response?.status === 401) onUnauthorized?.();
        return Promise.reject(retryError);
      }
    },
  );
}

export default axios;
