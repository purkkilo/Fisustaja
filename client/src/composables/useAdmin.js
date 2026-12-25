// Data side of the admin view: users, cups and competitions of everyone.
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { useMainStore } from "@/store";
import CompetitionService from "@/services/CompetitionService";
import UserService from "@/services/UserService";
import CupService from "@/services/CupService";
import { copyText } from "@/utils/clipboard";
import { showToast as notify } from "@/composables/useToast";
import { toast } from "@/composables/useToast";

export function useAdmin() {
  const store = useMainStore();
  const router = useRouter();

  const users = ref([]);
  const cups = ref([]);
  const competitions = ref([]);
  // the first load starts as the page opens
  const loadingUsers = ref(true);
  const loadingCups = ref(true);
  const loadingCompetitions = ref(true);
  const deleting = ref(false);
  const userId = ref(null);

  const ownCups = computed(() =>
    cups.value.filter((c) => c.user_id === userId.value),
  );
  const ownCompetitions = computed(() =>
    competitions.value.filter((c) => c.user_id === userId.value),
  );

  async function logoutExpired() {
    notify("notification.login-again");
    try {
      await UserService.logoutUser();
    } catch (err) {
      console.error(err);
    }
    store.clearSession();
    router.push({ path: "/login" });
  }

  async function load() {
    userId.value = store.user?._id;
    loadingUsers.value = loadingCups.value = loadingCompetitions.value = true;
    try {
      // Users first: an expired token logs the user out
      users.value = (await UserService.getUsers()).map((u) => ({
        ...u,
        menu: false,
      }));
      loadingUsers.value = false;

      cups.value = (await CupService.list())
        .map((c) => ({ ...c, select: `${c.name} (${c.year})` }))
        .sort((a, b) => a.select.localeCompare(b.select));
      loadingCups.value = false;

      const cupNames = new Map(cups.value.map((c) => [c._id, c.select]));
      const userNames = new Map(users.value.map((u) => [u._id, u.name]));
      competitions.value = (await CompetitionService.list())
        .map((c) => ({
          ...c,
          // the cup or user may have been deleted since
          cup_name: c.isCupCompetition ? (cupNames.get(c.cup_id) ?? "-") : "",
          username: userNames.get(c.user_id) ?? "-",
          start_date: new Date(c.start_date),
          end_date: new Date(c.end_date),
        }))
        .sort((a, b) => b.start_date - a.start_date);
    } catch (err) {
      if (err.response?.status === 401) await logoutExpired();
      else toast.failed(err, "errors.load-failed");
    } finally {
      loadingUsers.value =
        loadingCups.value =
        loadingCompetitions.value =
          false;
    }
  }

  async function deleteCompetition(competition) {
    deleting.value = true;
    notify("notification.deleting");
    try {
      await CompetitionService.deleteCompetition(competition._id);
      competitions.value = competitions.value.filter(
        (c) => c._id !== competition._id,
      );
    } catch (err) {
      console.error(err.message);
      notify("errors.something-wrong");
    } finally {
      deleting.value = false;
    }
  }

  /** The user's competitions and cups move to the signed in admin. */
  async function deleteUser(user) {
    try {
      const moved = await UserService.deleteUser(user._id);
      users.value = users.value.filter((u) => u._id !== user._id);
      const adopt = (item) =>
        item.user_id === user._id ? { ...item, user_id: userId.value } : item;
      cups.value = cups.value.map(adopt);
      competitions.value = competitions.value.map((c) =>
        c.user_id === user._id
          ? { ...adopt(c), username: store.user?.name ?? "-" }
          : c,
      );
      toast.success("admin-page.user-removed", {
        params: {
          name: user.name,
          competitions: moved.competitions,
          cups: moved.cups,
        },
      });
    } catch (err) {
      toast.failed(err, "errors.something-wrong");
    }
  }

  async function copy(value) {
    const ok = await copyText(String(value));
    notify(
      ok ? "notification.copied-to-clipboard" : "notification.copying-failed",
    );
  }

  return {
    users,
    cups,
    competitions,
    ownCups,
    ownCompetitions,
    loadingUsers,
    loadingCups,
    loadingCompetitions,
    deleting,
    load,
    deleteCompetition,
    deleteUser,
    copy,
  };
}
