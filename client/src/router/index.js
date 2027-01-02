import { createRouter, createWebHistory } from "vue-router";
import { useMainStore } from "@/store";
import { bootstrapAuth } from "@/composables/useAuthBootstrap";
import Home from "../views/Home.vue";
import { scrollBehavior } from "@/utils/scroll";
import {
  LEGACY_COMPETITION_PATHS,
  competitionPath,
  cupPath,
  lastCupId,
  legacyRedirect,
} from "@/utils/routes";

// meta.title: a translation key for the browser tab
// meta.usesLogin: open to everyone, but different for a user who is logged in
const routes = [
  {
    path: "/",
    name: "Home",
    component: Home,
    meta: {
      requiresAuth: false,
    },
  },
  {
    path: "/login",
    name: "login",
    component: () => import("../views/Login.vue"),
    meta: {
      title: "nav.login",
      requiresAuth: false,
      usesLogin: true,
    },
  },
  {
    path: "/register",
    name: "register",
    component: () => import("../views/Register.vue"),
    meta: {
      title: "shell.register-user",
      requiresAuth: true,
      is_admin: true,
    },
  },
  {
    // /public-results/<id> opens one competition: the link organizers share
    path: "/public-results/:id?",
    name: "PublicResults",
    component: () => import("../views/PublicResults.vue"),
    meta: {
      title: "shell.public-comps",
      requiresAuth: false,
    },
  },
  {
    path: "/public-cups/:id?",
    name: "PublicCups",
    component: () => import("../views/PublicCups.vue"),
    meta: {
      title: "shell.public-cups",
      requiresAuth: false,
    },
  },
  {
    // /public-names?name=<name>: public results by name
    path: "/public-names",
    name: "PublicNames",
    component: () => import("../views/PublicNames.vue"),
    meta: {
      title: "shell.public-names",
      requiresAuth: false,
    },
  },
  {
    // cup winners by year, biggest fishes and most wins
    path: "/public-records",
    name: "PublicRecords",
    component: () => import("../views/PublicRecords.vue"),
    meta: {
      title: "shell.public-records",
      requiresAuth: false,
    },
  },
  {
    path: "/privacy",
    name: "Privacy",
    component: () => import("../views/Privacy.vue"),
    meta: {
      title: "privacy-page.title",
      requiresAuth: false,
    },
  },
  {
    // the big screen at the venue: own competitions with a login, public
    // ones without (a TV doesn't need to log in)
    path: "/screen/:id",
    name: "BigScreen",
    component: () => import("../views/BigScreen.vue"),
    meta: {
      requiresAuth: false,
      usesLogin: true,
      bare: true,
    },
  },
  {
    path: "/dashboard",
    name: "dashboard",
    component: () => import("../views/Dashboard.vue"),
    meta: {
      title: "shell.home",
      requiresAuth: true,
    },
  },
  {
    path: "/profile",
    name: "profile",
    component: () => import("../views/Profile.vue"),
    meta: {
      title: "profile.title",
      requiresAuth: true,
    },
  },
  {
    path: "/admin",
    name: "admin",
    component: () => import("../views/Admin.vue"),
    meta: {
      title: "shell.admin",
      requiresAuth: true,
      is_admin: true,
    },
  },
  {
    path: "/cups/:id",
    name: "CupOverview",
    component: () => import("../views/CupOverview.vue"),
    meta: {
      title: "cup.normal",
      requiresAuth: true,
    },
  },
  {
    path: "/register-comp",
    name: "CreateComp",
    component: () => import("../views/CreateComp.vue"),
    meta: {
      title: "dashboard.new-competition",
      requiresAuth: true,
    },
  },
  {
    // One competition: the layout loads it once and shows its header
    path: "/c/:id",
    component: () => import("../views/CompetitionLayout.vue"),
    meta: {
      requiresAuth: true,
      competition: true,
    },
    children: [
      { path: "", redirect: (to) => competitionPath(to.params.id) },
      {
        path: "overview",
        name: "Overview",
        meta: { title: "steps.overview" },
        component: () => import("../views/Overview.vue"),
      },
      {
        path: "signing",
        name: "Signing",
        meta: { title: "steps.signing", changes: true },
        component: () => import("../views/Signing.vue"),
      },
      {
        path: "weighing",
        name: "Weighting",
        meta: { title: "steps.weighing", changes: true },
        component: () => import("../views/Weighting.vue"),
      },
      {
        path: "results",
        name: "Results",
        meta: { title: "steps.results" },
        component: () => import("../views/Results.vue"),
      },
      {
        path: "settings",
        name: "CompSettings",
        meta: { title: "steps.settings", changes: true },
        component: () => import("../views/CompSettings.vue"),
      },
    ],
  },
  // Addresses from before the id was in the address (old bookmarks)
  ...Object.keys(LEGACY_COMPETITION_PATHS).map((path) => ({
    path,
    redirect: () => legacyRedirect(path),
  })),
  {
    path: "/cup-overview",
    redirect: () => (lastCupId() ? cupPath(lastCupId()) : "/dashboard"),
  },
  {
    name: "404",
    path: "/404",
    component: () => import("../views/NotFound.vue"),
    meta: { title: "notfound-page.title" },
  },
  {
    path: "/:pathMatch(.*)*",
    redirect: { name: "404" },
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior,
});

router.beforeEach(async (to) => {
  const needed = to.matched.some(
    ({ meta }) => meta.requiresAuth || meta.usesLogin,
  );
  await bootstrapAuth({ needed });
  const store = useMainStore();

  if (!to.matched.some((record) => record.meta.requiresAuth)) {
    return true;
  }

  if (!store.logged_in) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }

  if (to.matched.some((record) => record.meta.is_admin) && !store.isAdmin) {
    return { name: "404" };
  }

  return true;
});

export default router;
