import { createApp, watch } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";
import i18n from "./i18n";
import vuetify from "./plugins/vuetify";
import { setupAuthInterceptor } from "./services/http";
import { useMainStore } from "./store";
import { toast } from "./composables/useToast";

const app = createApp(App);
const pinia = createPinia();

app.use(pinia);
app.use(router);
app.use(i18n);
app.use(vuetify);

// The session lives in HttpOnly cookies now; drop what older versions kept
for (const key of ["jwt", "user", "auth"]) localStorage.removeItem(key);

const store = useMainStore();
setupAuthInterceptor({
  onUnauthorized: () => {
    store.clearSession();
    if (router.currentRoute.value.meta?.requiresAuth) {
      toast.error("errors.session-expired");
      router.push({
        path: "/login",
        query: { redirect: router.currentRoute.value.fullPath },
      });
    }
  },
});

// An organizer's device keeps the app, to open it without a connection.
// Visitors of the public pages don't have to load what they don't see.
if (import.meta.env.PROD && navigator.serviceWorker) {
  watch(
    () => store.logged_in,
    (loggedIn) => {
      if (!loggedIn) return;
      navigator.serviceWorker.register("/sw.js").catch(console.error);
    },
  );
}

app.mount("#app");
