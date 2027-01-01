import { defineStore } from "pinia";
import { forgetCopies } from "@/utils/copies";
import { rememberUser } from "@/utils/rememberedUser";

const byBoatNumber = (a, b) =>
  parseInt(a.boat_number) - parseInt(b.boat_number);
// App-wide Pinia store. Prefer state fields directly (store.competition,
// store.isDark); getters below are derived views.
export const useMainStore = defineStore("main", {
  state: () => ({
    competition: null,
    cup: null,
    user: null,
    logged_in: false,
    is_admin: false,
    authChecked: false,
    isDark: false,
    lang: "fi",
  }),

  getters: {
    sortedSignees: (state) =>
      [...(state.competition?.signees ?? [])].sort(byBoatNumber),
    isLoggedIn: (state) => state.logged_in,
    isAdmin: (state) => state.is_admin,
    /** Can the user open this cup's or competition's own pages? */
    canManage: (state) => (item) => state.logged_in && !!item?.role,
  },

  actions: {
    setSession(user) {
      this.user = user
        ? {
            _id: user._id,
            name: user.name,
            email: user.email,
            is_admin: !!user.is_admin,
            createdAt: user.createdAt,
          }
        : null;
      this.logged_in = !!user;
      this.is_admin = !!user?.is_admin;
      rememberUser(this.user);
    },
    clearSession() {
      this.user = null;
      this.logged_in = false;
      this.is_admin = false;
      this.refreshCompetition(null);
      this.refreshCup(null);
      rememberUser(null);
      forgetCopies();
    },
    addSignee(signee) {
      if (!this.competition) return;
      this.competition.signees.push(signee);
    },
    removeSignee(signee) {
      if (!this.competition?.signees) return;
      const index = this.competition.signees.findIndex(
        (item) => item === signee || (signee._id && item._id === signee._id),
      );
      if (index > -1) {
        this.competition.signees.splice(index, 1);
      }
    },
    replaceSignee(found_signee) {
      if (!this.competition?.signees) return;
      // results have a Mongo `_id`; an `id` match was never found, so the
      // last signee used to be replaced instead
      const index = this.competition.signees.findIndex(
        (item) => item._id === found_signee._id,
      );
      if (index > -1) this.competition.signees.splice(index, 1, found_signee);
      else this.competition.signees.push(found_signee);
    },
    refreshCompetition(competition) {
      this.competition = competition;
    },
    refreshCup(cup) {
      this.cup = cup;
    },
  },
});
