<script setup lang="ts">
import Lights from "@renderer/components/lights/Lights.vue";
import Navbar from "@renderer/components/navbar/Navbar.vue";
import Gamepad from "@renderer/components/Gamepad.vue";
import type Light from "../../../shared/types/lights";
import type { LightPosition, Position } from "../../../shared/types/positions";
import lightImg from "@renderer/assets/light.png";
import {
  PAN_DEGREES,
  TILT_DEGREES,
  ipcErrorMessage,
} from "@renderer/utils/dmx";
import {
  CHANNEL,
  CHANNEL_LABELS,
  FIXTURE_CHANNELS,
  channelValue,
} from "../../../shared/dmx";
import { isValidLight, overlapping } from "../../../shared/lights";
import type Animation from "../../../shared/types/animations";
import type { DmxState } from "../../../shared/api";
import usePlayingAnimations from "@renderer/composables/usePlayingAnimations";
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

const router = useRouter();
const route = useRoute();

const lights = ref<Light[]>([]);
const selectedId = ref<string | null>(null);
const selected = computed(
  () => lights.value.find((l) => l.id === selectedId.value) ?? null,
);
const order = computed(
  () => lights.value.findIndex((l) => l.id === selectedId.value) + 1,
);
const positions = ref<Position[]>([]);
const lightPositions = ref<LightPosition[]>([]);
// A selected light shows its pan/tilt per position; none selected: the bare positions.
const shownPositions = computed<(Position & Partial<LightPosition>)[]>(() =>
  selectedId.value ? lightPositions.value : positions.value,
);
const animations = ref<Animation[]>([]);
const selectedAnimId = ref<string | null>(null);
const { playing, refresh: refreshPlaying } = usePlayingAnimations();
const dmx = ref<DmxState>({ connected: false, channels: [] });

// ---------- Settings of the selected light ----------
const form = reactive({ name: "", dmxStart: 1, dmxEnd: FIXTURE_CHANNELS });
const saveError = ref("");

const span = computed(() => Math.max(0, form.dmxEnd - form.dmxStart + 1));
const conflicts = computed(() =>
  overlapping(lights.value, form, selectedId.value ?? undefined),
);
const formValid = computed(() => isValidLight(form));

function resetForm(): void {
  saveError.value = "";
  if (!selected.value) return;
  const { name, dmxStart, dmxEnd } = selected.value;
  Object.assign(form, { name, dmxStart, dmxEnd });
}

async function saveLight(): Promise<void> {
  if (selectedId.value === null) return;
  try {
    await window.api.updateLight(selectedId.value, {
      name: form.name.trim(),
      dmxStart: form.dmxStart,
      dmxEnd: form.dmxEnd,
    });
    lights.value = await window.api.getAllLights();
    resetForm();
  } catch (e) {
    saveError.value = ipcErrorMessage(e);
  }
}

watch(selectedId, async (id) => {
  resetForm();
  lightPositions.value =
    id === null ? [] : await window.api.getAllPositionsByLightId(id);
});

// ---------- Animations ----------
const durationMs = (a: Animation): number => (a ? 0 : 0);
// a.steps.reduce((sum, s) => sum + (s.find((v) => v.type === "wait") ? s.data : 0), 0);
const formatDuration = (ms: number): string =>
  `${(ms / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

const selectedRun = computed(() =>
  selected.value ? playing.value.get(selected.value.id) : undefined,
);
const selectedAnim = computed(() =>
  animations.value.find((a) => a.id === selectedAnimId.value),
);
const lightsPlaying = (animationId: string): Light[] =>
  lights.value.filter((l) => playing.value.get(l.id)?.id === animationId);

const toast = ref("");
let toastTimer: ReturnType<typeof setTimeout> | undefined;
function showToast(msg: string): void {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ""), 4000);
}

function stopSelected(): void {
  if (!selected.value) return;
  window.api.stopAnimationByLightId(selected.value.id);
  refreshPlaying();
}

// ---------- "Lancer sur…" dialog ----------
const launchDialog = ref<HTMLDialogElement | null>(null);
const picked = ref<string[]>([]);
const allPicked = computed(() => picked.value.length === lights.value.length);

function openLaunch(): void {
  picked.value = selectedId.value ? [selectedId.value] : [];
  launchDialog.value?.showModal();
}

function launchStatus(light: Light): string {
  const run = playing.value.get(light.id);
  if (!run) return "Libre";
  return run.id === selectedAnimId.value
    ? "Joue déjà · redémarre"
    : `Remplace « ${run.name} »`;
}

function launch(): void {
  const anim = selectedAnim.value;
  if (!anim || !picked.value.length) return;
  window.api.startAnimations(
    picked.value.map((lightId) => ({ animationId: anim.id, lightId })),
  );
  const n = picked.value.length;
  const target =
    n === 1
      ? lights.value.find((l) => l.id === picked.value[0])?.name
      : `${n} lyres`;
  showToast(`« ${anim.name} » lancée sur ${target}`);
  launchDialog.value?.close();
  refreshPlaying();
}

function onLaunchClick(e: MouseEvent): void {
  if (e.target === launchDialog.value) launchDialog.value?.close(); // backdrop
}

// ---------- Live DMX output of the selected light ----------
const CHANNEL_COLORS: Record<number, string> = {
  7: "var(--c-danger)",
  8: "var(--c-success)",
  9: "var(--c-blue)",
  10: "var(--c-text)",
};
const channels = computed(() => {
  const light = selected.value;
  if (!light) return [];
  return Array.from({ length: light.dmxEnd - light.dmxStart + 1 }, (_, i) => {
    const value = channelValue(dmx.value.channels, light, i);
    return {
      abs: light.dmxStart + i,
      label: CHANNEL_LABELS[i] ?? `Canal ${i + 1}`,
      value,
      bar: {
        width: `${Math.round((value / 255) * 100)}%`,
        background: CHANNEL_COLORS[i] ?? "var(--c-accent)",
      },
    };
  });
});

let dmxTimer: ReturnType<typeof setInterval> | undefined;
const refreshDmx = async (): Promise<void> => {
  dmx.value = await window.api
    .getDmxState()
    .catch(() => ({ connected: false, channels: [] }));
};

async function initialize(): Promise<void> {
  [lights.value, animations.value, positions.value] = await Promise.all([
    window.api.getAllLights(),
    window.api.getAllAnimations(),
    window.api.getAllPositions(),
  ]);
  selectedAnimId.value = animations.value[0]?.id ?? null;
  // ?light=<id> when coming back from another screen (new light, positions).
  const fromRoute = lights.value.find((l) => l.id === route.query.light);
  selectedId.value = (fromRoute ?? lights.value[0])?.id ?? null;
}

onMounted(async () => {
  initialize();
  refreshDmx();
  dmxTimer = setInterval(refreshDmx, 250);
});
onUnmounted(() => {
  clearInterval(dmxTimer);
  clearTimeout(toastTimer);
});

function goToTest(): void {
  router.push({ path: "/test", query: { lightId: selectedId.value } });
}

function goToPositions(): void {
  router.push({ path: "/positions", query: { lightId: selectedId.value } });
}

function goToAnimations(animationId?: string): void {
  router.push({
    path: "/animations",
    query: { animationId: animationId },
  });
}

function deleteAnimation(animationId: string): void {
  if (!animationId) {
    throw new Error("Animation id is undefined");
  }
  window.api.deleteAnimation(animationId);
  initialize();
}
</script>

<template>
  <div class="home">
    <Navbar :dmx-connected="dmx.connected" :running="playing.size" />

    <div class="layout">
      <!-- Sidebar -->
      <aside class="sidebar">
        <Lights
          v-model="selectedId"
          :lights="lights"
          :playing="playing"
          @new="router.push('/lights/new')"
        />

        <section class="stack side-section">
          <div class="row section-head">
            <h2 class="eyebrow">Positions</h2>
            <button
              type="button"
              class="btn btn-link"
              :disabled="!selected"
              @click="goToPositions"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                aria-hidden="true"
              >
                <path d="M8 3.5v9M3.5 8h9" />
              </svg>
              Nouvelle
            </button>
          </div>
          <div class="list">
            <div v-for="p in shownPositions" :key="p.id" class="position-row">
              <span class="pos-icon"
                ><svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  aria-hidden="true"
                >
                  <circle cx="8" cy="8" r="5" />
                  <path d="M8 1.5v2.5M8 12v2.5M1.5 8H4M12 8h2.5" /></svg
              ></span>
              <span class="position-name"
                >{{ p.name }}{{ p.isDefault ? " (Défaut)" : "" }}</span
              >
              <span class="mono muted small">{{
                p.pan == null ? "—" : `${p.pan} · ${p.tilt}`
              }}</span>
              <!-- Squelette : suppression pas encore branchée -->
              <button
                type="button"
                class="row-action row-action-danger"
                :aria-label="`Supprimer ${p.name}`"
                title="Supprimer la position"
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
                  <path
                    d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.5M9 7v3.5"
                  />
                </svg>
              </button>
            </div>
            <p v-if="!shownPositions.length" class="muted empty">
              Aucune position enregistrée
            </p>
          </div>
        </section>
      </aside>

      <!-- Content -->
      <main class="content">
        <section v-if="!selected" class="card empty-state">
          <h1 class="empty-title">Aucune lyre</h1>
          <p class="text-2">
            Enregistrez une lyre pour la piloter, lui associer une position et
            lancer des animations.
          </p>
          <RouterLink to="/lights/new" class="btn btn-primary">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M8 3.5v9M3.5 8h9" />
            </svg>
            Enregistrer une lyre
          </RouterLink>
        </section>

        <template v-else>
          <!-- Selected light -->
          <section class="card hero">
            <div
              class="stage hero-stage"
              role="img"
              aria-label="Aperçu de la lyre"
            >
              <img :src="lightImg" alt="" />
            </div>
            <div class="hero-info">
              <div class="stack hero-head">
                <div class="row wrap hero-kicker">
                  <span>Lyre sélectionnée</span>
                  <span v-if="selectedRun" class="badge"
                    ><span class="dot dot-success"></span>Joue «
                    {{ selectedRun.name }} »</span
                  >
                </div>
                <h1 class="hero-title">{{ selected.name }}</h1>
              </div>
              <dl class="hero-meta">
                <div>
                  <dt>Canaux</dt>
                  <dd class="mono">
                    {{ selected.dmxStart }} → {{ selected.dmxEnd }}
                  </dd>
                </div>
                <div>
                  <dt>Empreinte</dt>
                  <dd class="mono">
                    {{ selected.dmxEnd - selected.dmxStart + 1 }} canaux
                  </dd>
                </div>
              </dl>
              <div class="row wrap">
                <button
                  type="button"
                  class="btn btn-primary"
                  @click="goToPositions"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="5" />
                    <path d="M8 1.5v2.5M8 12v2.5M1.5 8H4M12 8h2.5" />
                  </svg>
                  Associer une position
                </button>
                <button type="button" class="btn" @click="goToTest">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    aria-hidden="true"
                  >
                    <path d="M2.5 5h11M2.5 11h11" />
                    <circle
                      cx="5.5"
                      cy="5"
                      r="1.75"
                      fill="var(--c-surface-2)"
                    />
                    <circle
                      cx="10.5"
                      cy="11"
                      r="1.75"
                      fill="var(--c-surface-2)"
                    />
                  </svg>
                  Test libre
                </button>
              </div>
            </div>
          </section>

          <div class="duo">
            <!-- Light settings -->
            <form class="card stack" @submit.prevent="saveLight">
              <h2 class="h2">Paramètres de la lyre</h2>
              <div class="form-grid">
                <!-- Squelette : ordre pas encore géré -->
                <label class="field"
                  >Ordre
                  <select class="input" disabled>
                    <option>{{ order }}</option>
                  </select>
                </label>
                <label class="field"
                  >Nom
                  <input
                    v-model="form.name"
                    class="input"
                    type="text"
                    maxlength="100"
                    required
                  />
                </label>
                <label class="field"
                  >Début du canal DMX
                  <input
                    v-model.number="form.dmxStart"
                    class="input mono"
                    type="number"
                    min="1"
                    max="512"
                    required
                  />
                </label>
                <label class="field"
                  >Fin du canal DMX
                  <input
                    v-model.number="form.dmxEnd"
                    class="input mono"
                    type="number"
                    min="1"
                    max="512"
                    required
                  />
                </label>
              </div>
              <div class="row wrap form-foot">
                <span
                  class="small-13"
                  :class="conflicts.length ? 'text-danger' : 'muted'"
                >
                  <span class="mono text-2">{{ span }} canaux</span>
                  {{
                    conflicts.length
                      ? `chevauche ${conflicts.map((l) => l.name).join(", ")}`
                      : "aucun conflit d'adresse"
                  }}
                </span>
                <div class="row">
                  <button
                    type="button"
                    class="btn btn-ghost"
                    @click="resetForm"
                  >
                    Annuler
                  </button>
                  <button type="submit" class="btn" :disabled="!formValid">
                    Enregistrer
                  </button>
                </div>
              </div>
              <p v-if="saveError" class="small-13 text-danger" role="alert">
                {{ saveError }}
              </p>
            </form>

            <!-- Animations -->
            <section class="card stack">
              <div class="row section-head">
                <h2 class="h2">Animations</h2>
                <button
                  type="button"
                  class="btn btn-link"
                  @click="goToAnimations()"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    aria-hidden="true"
                  >
                    <path d="M8 3.5v9M3.5 8h9" />
                  </svg>
                  Nouvelle animation
                </button>
              </div>
              <div role="radiogroup" aria-label="Animations" class="anim-list">
                <div v-for="a in animations" :key="a.id" class="anim-row">
                  <button
                    type="button"
                    role="radio"
                    class="row-select"
                    :aria-checked="a.id === selectedAnimId"
                    @click="selectedAnimId = a.id"
                  >
                    <span class="radio"></span>
                    <span class="anim-name">{{ a.name }}</span>
                    <span
                      v-if="lightsPlaying(a.id).length"
                      class="anim-run"
                      :title="`En cours sur ${lightsPlaying(a.id)
                        .map((l) => l.name)
                        .join(', ')}`"
                      ><span class="dot dot-success"></span
                      >{{
                        lightsPlaying(a.id).length === 1
                          ? lightsPlaying(a.id)[0].name
                          : `${lightsPlaying(a.id).length} lyres`
                      }}</span
                    >
                    <span class="muted small">{{ a.steps.length }} blocs</span>
                    <span class="mono muted small anim-dur">{{
                      formatDuration(durationMs(a))
                    }}</span>
                  </button>
                  <button
                    type="button"
                    class="row-action"
                    :aria-label="`Modifier ${a.name}`"
                    title="Modifier dans l'éditeur"
                    @click="goToAnimations(a.id)"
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
                      <path d="M10.5 3 13 5.5 6 12.5H3.5V10z" />
                      <path d="M9 4.5 11.5 7" />
                    </svg>
                  </button>
                  <!-- Squelette : suppression pas encore branchée -->
                  <button
                    type="button"
                    class="row-action row-action-danger"
                    :aria-label="`Supprimer ${a.name}`"
                    title="Supprimer l'animation"
                    @click="deleteAnimation(a.id)"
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
                      <path
                        d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.5M9 7v3.5"
                      />
                    </svg>
                  </button>
                </div>
              </div>
              <p v-if="!animations.length" class="muted small-13">
                Aucune animation. Créez-en une avec « Nouvelle animation ».
              </p>
              <div class="row wrap anim-actions">
                <button
                  v-if="animations.length"
                  type="button"
                  class="btn"
                  aria-haspopup="dialog"
                  :disabled="!selectedAnim"
                  @click="openLaunch"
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
                  Lancer sur…
                </button>
                <button
                  v-if="selectedRun"
                  type="button"
                  class="btn btn-danger"
                  @click="stopSelected"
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
                  Stopper sur {{ selected.name }}
                </button>
              </div>
            </section>

            <!-- Live DMX channels -->
            <section class="card stack">
              <div class="row section-head">
                <h2 class="h2">Canaux DMX</h2>
                <span class="muted small">{{
                  dmx.connected ? "Sortie en direct" : "Interface déconnectée"
                }}</span>
              </div>
              <div
                class="channels"
                role="img"
                :aria-label="`Valeurs des ${channels.length} canaux DMX de la lyre`"
              >
                <div v-for="c in channels" :key="c.abs" class="channel">
                  <span class="mono channel-val">{{ c.value }}</span>
                  <span class="vbar"
                    ><span
                      :style="{
                        height: c.bar.width,
                        background: c.bar.background,
                      }"
                    ></span
                  ></span>
                  <span class="mono muted channel-abs">{{ c.abs }}</span>
                  <span class="channel-label" :title="c.label">{{
                    c.label
                  }}</span>
                </div>
              </div>
            </section>

            <!-- Gamepad -->
            <section class="card stack">
              <div class="row section-head">
                <h2 class="h2">Manette en direct</h2>
                <span class="muted small">Entrées reçues</span>
              </div>
              <!-- Squelette : manette pas encore lue sur cet écran -->
              <div class="pad-wrap">
                <Gamepad :pad="null" />
              </div>
              <div class="pt-tiles">
                <div class="card-inset pt-tile">
                  <span class="muted small">Pan</span>
                  <span class="mono pt-val"
                    >{{ channelValue(dmx.channels, selected, CHANNEL.pan) }}
                    <span class="muted pt-unit"
                      >/ 255 ·
                      {{
                        Math.round(
                          (channelValue(dmx.channels, selected, CHANNEL.pan) /
                            255) *
                            PAN_DEGREES,
                        )
                      }}°</span
                    ></span
                  >
                </div>
                <div class="card-inset pt-tile">
                  <span class="muted small">Tilt</span>
                  <span class="mono pt-val"
                    >{{ channelValue(dmx.channels, selected, CHANNEL.tilt) }}
                    <span class="muted pt-unit"
                      >/ 255 ·
                      {{
                        Math.round(
                          (channelValue(dmx.channels, selected, CHANNEL.tilt) /
                            255) *
                            TILT_DEGREES,
                        )
                      }}°</span
                    ></span
                  >
                </div>
              </div>
            </section>
          </div>
        </template>
      </main>
    </div>

    <!-- Launch the selected animation on one or more lights -->
    <dialog
      ref="launchDialog"
      class="dialog"
      aria-labelledby="launch-title"
      aria-describedby="launch-note"
      @click="onLaunchClick"
    >
      <form class="stack dialog-body" @submit.prevent="launch">
        <div class="stack launch-head">
          <span class="muted small-13">Lancer l'animation</span>
          <h2 id="launch-title" class="h1">{{ selectedAnim?.name }}</h2>
        </div>
        <div class="stack launch-lights">
          <div class="row section-head">
            <h3 id="launch-lights" class="eyebrow">Lyres</h3>
            <button
              type="button"
              class="btn btn-link"
              @click="picked = allPicked ? [] : lights.map((l) => l.id)"
            >
              {{ allPicked ? "Tout décocher" : "Tout cocher" }}
            </button>
          </div>
          <fieldset aria-labelledby="launch-lights" class="launch-list">
            <label
              v-for="l in lights"
              :key="l.id"
              class="launch-row"
              :class="{ on: picked.includes(l.id) }"
            >
              <input v-model="picked" type="checkbox" :value="l.id" />
              <span class="launch-info">
                <span class="launch-name">{{ l.name }}</span>
                <span class="mono muted small"
                  >DMX {{ l.dmxStart }} → {{ l.dmxEnd }}</span
                >
              </span>
              <span
                class="small"
                :class="playing.has(l.id) ? 'text-warn' : 'muted'"
                >{{ launchStatus(l) }}</span
              >
            </label>
          </fieldset>
          <p id="launch-note" class="text-2 small-13">
            {{
              picked.length > 1
                ? `Les ${picked.length} lyres démarreront ensemble, synchronisées. Les autres gardent leur animation.`
                : picked.length === 1
                  ? "Les autres lyres gardent leur animation."
                  : "Cochez au moins une lyre."
            }}
          </p>
        </div>
        <div class="row wrap dialog-actions">
          <button
            type="button"
            class="btn btn-ghost"
            @click="launchDialog?.close()"
          >
            Annuler
          </button>
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="!picked.length"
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
            {{
              picked.length === 0
                ? "Lancer"
                : picked.length === 1
                  ? "Lancer sur 1 lyre"
                  : `Lancer sur ${picked.length} lyres`
            }}
          </button>
        </div>
      </form>
    </dialog>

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
.home {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.layout {
  display: flex;
  flex-wrap: wrap;
  flex: 1;
}

.sidebar {
  flex: 0 0 272px;
  padding: 20px 12px;
  border-right: 1px solid var(--c-border);
  background: var(--c-bg-deep);
  display: flex;
  flex-direction: column;
  gap: 32px;
}

.side-section {
  gap: 8px;
}

.section-head {
  justify-content: space-between;
}

.side-section .section-head {
  padding-left: 8px;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.position-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 4px 0 8px;
  border-radius: var(--r-md);
}

.pos-icon {
  display: flex;
  color: var(--c-text-muted);
}

.position-name {
  flex: 1;
  min-width: 0;
  font-size: 18px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.empty {
  padding: 8px;
  font-size: 16px;
}

.content {
  flex: 1 1 560px;
  min-width: 0;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.text-2 {
  color: var(--c-text-2);
}

.text-danger {
  color: var(--c-danger-text);
}

.small-13 {
  font-size: 16px;
}

/* Empty state */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  padding: 32px;
}

.empty-title {
  font-size: 30px;
  font-weight: 500;
}

/* Hero */
.hero {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 24px;
}

.hero-stage {
  flex: 0 0 320px;
  height: 168px;
}

.hero-stage img {
  position: absolute;
  right: 12px;
  bottom: 4px;
  width: 132px;
  height: 132px;
  object-fit: contain;
}

.hero-info {
  flex: 1 1 320px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.hero-head {
  gap: 4px;
}

.hero-kicker {
  gap: 12px;
  font-size: 16px;
  color: var(--c-text-muted);
}

.hero-title {
  font-size: 35px;
  line-height: 1.15;
  font-weight: 500;
}

.hero-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 32px;
}

.hero-meta div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hero-meta dt {
  font-size: 15px;
  color: var(--c-text-muted);
}

.hero-meta dd {
  margin: 0;
  font-size: 18px;
}

/* Cards grid */
.duo {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 420px;
  gap: 24px;
}

@media (max-width: 1100px) {
  .duo {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 720px) {
  .sidebar {
    flex-basis: 100%;
    border-right: 0;
  }

  .hero-stage {
    flex-basis: 100%;
  }
}

/* Settings */
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px 12px;
}

.form-foot {
  margin-top: auto;
  justify-content: space-between;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--c-border);
}

/* Animations */
.anim-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.anim-row {
  display: flex;
  align-items: center;
}

.anim-row .row-select {
  flex: 1;
  min-width: 0;
  height: 38px;
  min-height: 0;
  padding: 0 8px 0 12px;
}

.anim-row .row-select:disabled {
  cursor: not-allowed;
}

.anim-name {
  flex: 1;
  min-width: 0;
  font-size: 18px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.anim-dur {
  width: 48px;
  text-align: right;
}

.anim-run {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  max-width: 40%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 15px;
  color: var(--c-success-soft);
}

.anim-actions {
  margin-top: auto;
}

.anim-actions .btn {
  flex: 1 1 160px;
}

/* Launch dialog */
.dialog {
  width: calc(100% - 32px);
  max-width: 520px;
  max-height: calc(100vh - 32px);
  margin: auto;
  padding: 24px;
  border-radius: var(--r-xl);
  background: var(--c-surface);
  border: 1px solid rgba(238, 236, 232, 0.1);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
  color: var(--c-text);
}

.dialog::backdrop {
  background: rgba(8, 8, 7, 0.72);
}

.dialog-body {
  gap: 20px;
}

.dialog-actions {
  justify-content: flex-end;
}

.launch-head {
  gap: 4px;
}

.launch-lights {
  gap: 8px;
}

.launch-list {
  margin: 0;
  padding: 0;
  border: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.launch-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
  padding: 6px 12px;
  border-radius: var(--r-md);
  border: 1px solid var(--c-border);
  cursor: pointer;
}

.launch-row.on {
  background: var(--c-surface-2);
  border-color: rgba(240, 160, 48, 0.32);
}

.launch-row input {
  width: 18px;
  height: 18px;
  flex: none;
  margin: 0;
  accent-color: var(--c-accent);
}

.launch-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.launch-name {
  font-size: 18px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.text-warn {
  flex: none;
  color: #f3c27a;
}

/* DMX channels: one vertical bar per channel */
.channels {
  flex: 1;
  display: flex;
  gap: 4px;
}

.channel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.channel-val {
  font-size: 15px;
}

.vbar {
  position: relative;
  flex: 1;
  min-height: 176px;
  width: 20px;
  max-width: 100%;
  border-radius: var(--r-xs);
  background: var(--c-bg-deep);
  overflow: hidden;
}

.vbar span {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
}

.channel-abs {
  font-size: 14px;
}

.channel-label {
  max-width: 100%;
  font-size: 14px;
  color: var(--c-text-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Gamepad */
.pad-wrap {
  display: flex;
  justify-content: center;
}

.pt-tiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.pt-tile {
  display: flex;
  flex-direction: column;
  gap: 4px;
  border: 1px solid var(--c-border);
}

.pt-val {
  font-size: 30px;
  line-height: 1;
  font-weight: 500;
}

.pt-unit {
  font-size: 15px;
  font-weight: 400;
}
</style>
