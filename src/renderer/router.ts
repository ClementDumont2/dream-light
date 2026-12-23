import { createRouter, createWebHashHistory } from "vue-router";
import Test from "./src/views/Test.vue";
import Home from "./src/views/Home.vue";
import LightNew from "./src/views/LightNew.vue";
import Positions from "./src/views/Positions.vue";
import Animation from "./src/views/Animation.vue";
import Running from "./src/views/Running.vue";
import Settings from "./src/views/Settings.vue";
import type { StateName } from "../shared/messages";

const routes = [
  {
    path: "/",
    component: Home,
    meta: { state: "home-state" },
  },
  {
    path: "/lights/new",
    component: LightNew,
    meta: { state: "home-state" },
  },
  {
    path: "/settings",
    component: Settings,
    meta: { state: "home-state" },
  },
  {
    path: "/positions",
    component: Positions,
    meta: { state: "position-state" },
  },
  {
    path: "/test",
    component: Test,
    meta: { state: "test-state" },
  },
  {
    path: "/animations",
    children: [
      {
        path: "",
        component: Animation,
        meta: { state: "animation-state" },
      },
      {
        path: "running",
        component: Running,
        meta: { state: "home-state" },
      },
    ],
  },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

router.afterEach((to) => window.api.forceState(to.meta.state as StateName));

export default router;
