<script setup lang="ts">
import Navbar from "@renderer/components/navbar/Navbar.vue";
import usePlayingAnimations from "@renderer/composables/usePlayingAnimations";
import type Light from "../../../shared/types/lights";
import lightImg from "@renderer/assets/light.png";
import { computed, onMounted, onUnmounted, ref } from "vue";

const { playing, refresh } = usePlayingAnimations();
const lights = ref<Light[]>([]);
const dmxConnected = ref(false);

onMounted(async () => {
  lights.value = await window.api.getAllLights();
  dmxConnected.value =
    (await window.api.getDmxState().catch(() => null))?.connected ?? false;
});

// One card per animation, with the lights playing it.
const groups = computed(() => {
  const byAnim = new Map<
    string,
    { id: string; name: string; lights: Light[] }
  >();
  for (const light of lights.value) {
    const anim = playing.value.get(light.id);
    if (!anim) continue;
    const group = byAnim.get(anim.id) ?? {
      id: anim.id,
      name: anim.name,
      lights: [],
    };
    group.lights.push(light);
    byAnim.set(anim.id, group);
  }
  return [...byAnim.values()];
});

const running = computed(
  () => lights.value.filter((l) => playing.value.has(l.id)).length,
);
const summary = computed(() => {
  const n = running.value;
  const total = lights.value.length;
  if (n === 0) return "Aucune lyre ne joue d'animation";
  return n === 1
    ? `1 lyre sur ${total} joue une animation`
    : `${n} lyres sur ${total} jouent une animation`;
});

const toast = ref("");
let toastTimer: ReturnType<typeof setTimeout> | undefined;
onUnmounted(() => clearTimeout(toastTimer));

function done(msg: string): void {
  refresh();
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ""), 4000);
}

function stopLight(light: Light): void {
  window.api.stopAnimationByLightId(light.id);
  done(`Arrêtée sur ${light.name}`);
}

function stopAnimation(group: { id: string; name: string }): void {
  window.api.stopAnimationByAnimationId(group.id);
  done(`« ${group.name} » arrêtée partout`);
}

function stopAll(): void {
  playing.value.forEach((_, lightId) =>
    window.api.stopAnimationByLightId(lightId),
  );
  done("Toutes les animations sont arrêtées");
}
</script>

<template>
  <div class="page-root">
    <Navbar :dmx-connected="dmxConnected" :running="running">
      <RouterLink
        to="/"
        class="btn btn-icon"
        aria-label="Retour au tableau de bord"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M10 3.5 5.5 8l4.5 4.5" />
        </svg>
      </RouterLink>
    </Navbar>

    <main class="content">
      <div class="row wrap title-row">
        <div class="stack title-text">
          <h1 class="title">Animations en cours</h1>
          <p class="text-2">{{ summary }}</p>
        </div>
        <button
          type="button"
          class="btn btn-danger"
          :disabled="!running"
          @click="stopAll"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            aria-hidden="true"
          >
            <rect x="4" y="4" width="8" height="8" rx="1" />
          </svg>
          Tout arrêter
        </button>
      </div>

      <div class="columns">
        <section aria-labelledby="by-light" class="stack by-light">
          <h2 id="by-light" class="h2">Par lyre</h2>
          <ul class="stack list">
            <li v-for="l in lights" :key="l.id" class="card light-row">
              <div class="row light-id">
                <span class="thumb"><img :src="lightImg" alt="" /></span>
                <span class="light-text">
                  <span class="light-name">{{ l.name }}</span>
                  <span class="mono muted small"
                    >DMX {{ l.dmxStart }} → {{ l.dmxEnd }}</span
                  >
                </span>
              </div>
              <div v-if="playing.get(l.id)" class="row wrap light-state">
                <span class="badge anim-name"
                  ><span class="dot dot-success"></span
                  >{{ playing.get(l.id)?.name }}</span
                >
                <button
                  type="button"
                  class="btn btn-danger"
                  :aria-label="`Arrêter ${playing.get(l.id)?.name} sur ${l.name}`"
                  @click="stopLight(l)"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    aria-hidden="true"
                  >
                    <rect x="4" y="4" width="8" height="8" rx="1" />
                  </svg>
                  Arrêter
                </button>
              </div>
              <div v-else class="row wrap light-state">
                <span class="badge"><span class="dot"></span>Libre</span>
                <RouterLink
                  :to="{ path: '/', query: { light: l.id } }"
                  class="btn"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 3.5v9l7.5-4.5z" />
                  </svg>
                  Lancer une animation
                </RouterLink>
              </div>
            </li>
          </ul>
        </section>

        <aside aria-labelledby="by-anim" class="stack by-anim">
          <h2 id="by-anim" class="h2">Par animation</h2>
          <section v-for="g in groups" :key="g.id" class="card stack group">
            <div class="row group-head">
              <div class="group-text">
                <h3 class="group-name">{{ g.name }}</h3>
                <span class="muted small">{{
                  g.lights.length === 1 ? "1 lyre" : `${g.lights.length} lyres`
                }}</span>
              </div>
              <button
                type="button"
                class="btn btn-sm btn-ghost"
                :aria-label="`Arrêter ${g.name} sur toutes les lyres`"
                @click="stopAnimation(g)"
              >
                Arrêter partout
              </button>
            </div>
            <ul
              class="row wrap chips"
              :aria-label="`Lyres qui jouent ${g.name}`"
            >
              <li v-for="l in g.lights" :key="l.id" class="chip">
                {{ l.name }}
              </li>
            </ul>
          </section>
          <p v-if="!groups.length" class="empty">
            Aucune animation ne tourne. Lancez-en une depuis le tableau de bord.
          </p>
        </aside>
      </div>
    </main>

    <div class="toast-wrap" role="status" aria-live="polite">
      <span v-if="toast" class="toast">
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m3.5 8.5 3 3 6-7" />
        </svg>
        {{ toast }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.page-root {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}
.content {
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 32px 24px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.title-row {
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}
.title-text {
  gap: 4px;
}
.title {
  font-size: 28px;
  line-height: 1.15;
  font-weight: 500;
}
.text-2 {
  font-size: 14px;
  color: var(--c-text-2);
}
.columns {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 24px;
}
.by-light {
  flex: 999 1 600px;
  min-width: 0;
  gap: 12px;
}
.by-anim {
  flex: 1 1 320px;
  min-width: 0;
  gap: 12px;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  gap: 8px;
}
.light-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px 24px;
  padding: 16px;
  border-radius: var(--r-lg);
}
.light-id {
  flex: 1 1 200px;
  min-width: 0;
  gap: 12px;
}
.thumb {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: var(--r-md);
  background: var(--c-bg-deep);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.thumb img {
  width: 36px;
  height: 36px;
  object-fit: contain;
}
.light-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.light-name {
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.light-state {
  flex: 3 1 480px;
  min-width: 0;
  justify-content: space-between;
  gap: 12px;
}
.anim-name {
  font-size: 14px;
  font-weight: 500;
  color: var(--c-text);
}
.group {
  gap: 12px;
  padding: 16px;
  border-radius: var(--r-lg);
}
.group-head {
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.group-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.group-name {
  font-size: 14px;
  font-weight: 500;
}
.chips {
  list-style: none;
  margin: 0;
  padding: 0;
  gap: 6px;
}
.chip {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  border-radius: var(--r-sm);
  background: var(--c-surface-2);
  font-size: 13px;
}
.empty {
  padding: 16px;
  border-radius: var(--r-lg);
  border: 1px dashed rgba(238, 236, 232, 0.16);
  font-size: 14px;
  color: var(--c-text-2);
}
</style>
