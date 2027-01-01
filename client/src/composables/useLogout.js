// Logging out, from the menu and from the profile page.
import { useRoute, useRouter } from "vue-router";
import { useMainStore } from "@/store";
import UserService from "@/services/UserService";
import { toast } from "@/composables/useToast";

export function useLogout() {
  const store = useMainStore();
  const route = useRoute();
  const router = useRouter();

  return async function logout() {
    // leave the page first: with unsaved changes the user may still stay
    if (route.path !== "/" && (await router.push({ path: "/" }))) return;
    await UserService.logoutUser();
    store.clearSession();
    toast.success("notification.logout-success");
  };
}
