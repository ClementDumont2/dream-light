<script setup lang="ts">
import type Light from "../../../shared/types/lights";
import type { LightPosition } from "../../../shared/types/positions";
import lightImg from "@renderer/assets/light.png";
import Gamepad from "@renderer/components/Gamepad.vue";
import { useGamepad } from "@renderer/composables/useGamepad";
import { rgbToHex } from "../../../shared/color";
import { CHANNEL, channelValue } from "../../../shared/dmx";
import type { DmxState } from "../../../shared/api";
import type { ControllerInputs } from "../../../shared/messages";
import type Animation from "../../../shared/types/animations";
import usePlayingAnimations from "@renderer/composables/usePlayingAnimations";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";

const route = useRoute();
const lightId = String(route.query.lightId);

const light = ref<Light | null>(null);
const order = ref(0);
const positions = ref<LightPosition[]>([]);
const color = ref("#ff3b30");
const pan = ref(128);
const tilt = ref(96);
const animations = ref<Animation[]>([]);
const selectedAnimId = ref<string | null>(null);
const { playing, refresh: refreshPlaying } = usePlayingAnimations();
const playingHere = computed(() => playing.value.get(lightId));
const isStaticModeEnabled = ref(false);
const dmx = ref<DmxState>({ connected: false, channels: [] });

const SWATCHES = [
  ["#ff3b30", "Rouge"],
  ["#f5a524", "Ambre"],
  ["#34d399", "Vert"],
  ["#3b82f6", "Bleu"],
  ["#d946ef", "Magenta"],
  ["#ffffff", "Blanc"],
] as const;

// ---------- Output preview: what the DMX interface is really sending ----------
const live = computed(() => {
  const l = light.value;
  const ch = (o: number): number =>
    l ? channelValue(dmx.value.channels, l, o) : 0;
  return {
    pan: ch(CHANNEL.pan),
    tilt: ch(CHANNEL.tilt),
    color: rgbToHex({
      r: ch(CHANNEL.red),
      g: ch(CHANNEL.green),
      b: ch(CHANNEL.blue),
    }),
  };
});
const halo = computed(() => ({
  background: `radial-gradient(circle, ${live.value.color} 0%, rgba(0, 0, 0, 0) 65%)`,
}));

// ---------- Commands (handled by test-state on the selected light) ----------
const clampDmx = (v: number): number =>
  Math.max(0, Math.min(255, Math.round(Number(v) || 0)));
const sendColor = (hex = color.value): void => window.api.setColor(hex);

function sendPan(value = pan.value): void {
  pan.value = clampDmx(value);
  window.api.setPan(value);
}
function sendTilt(value = tilt.value): void {
  tilt.value = clampDmx(value);
  window.api.setTilt(value);
}
const random = (): number => Math.floor(Math.random() * 256);

const sendIntensityMode = (): void =>
  window.api.setIntensityMode(isStaticModeEnabled.value ? "static" : "dynamic");

function gotoPosition(p: LightPosition): void {
  window.api.goToPosition(p.id);
  [pan.value, tilt.value] = [p.pan ?? pan.value, p.tilt ?? tilt.value]; // keep the inputs in sync
}

// ---------- Animation on this light (test-state runs the playback loop) ----------
function toggleAnimation(): void {
  if (playingHere.value) window.api.stopAnimationByLightId(lightId);
  else if (selectedAnimId.value)
    window.api.startAnimation(selectedAnimId.value, lightId);
  refreshPlaying();
}

const pad = ref<ControllerInputs | null>(null);
const isControllerConnected = useGamepad((gp) => {
  const axes = [...gp.axes];
  const buttons = gp.buttons.map((b) => b.value);
  pad.value = { axes, buttons };
  window.api.sendControllerUpdate(axes, buttons);
});

let dmxTimer: ReturnType<typeof setInterval> | undefined;
const refreshDmx = async (): Promise<void> => {
  dmx.value = await window.api
    .getDmxState()
    .catch(() => ({ connected: false, channels: [] }));
};

onMounted(async () => {
  window.api.selectLight(lightId);
  const lights = await window.api.getAllLights();
  light.value = lights.find((l) => l.id === lightId) ?? null;
  order.value = lights.findIndex((l) => l.id === lightId) + 1;
  positions.value = await window.api.getAllPositionsByLightId(lightId);
  animations.value = await window.api.getAllAnimations();
  selectedAnimId.value = animations.value[0]?.id ?? null;
  refreshDmx();
  dmxTimer = setInterval(refreshDmx, 150);
});
onUnmounted(() => clearInterval(dmxTimer));
// A test stays a test: leaving the screen stops it. Before the route changes,
// while test-state still handles the stop (position-state would ignore it).
onBeforeRouteLeave(() => {
  if (playingHere.value) window.api.stopAnimationByLightId(lightId);
});
</script>

<template>
  <div class="page-root">
    <header class="app-header">
      <div class="row head-left">
        <RouterLink
          :to="{ path: '/', query: { light: lightId } }"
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
        <img :src="lightImg" alt="" class="head-img" />
        <div class="head-text">
          <span v-if="light" class="muted head-sub"
            >Lyre {{ order }} · {{ light.name }} ·
            <span class="mono"
              >DMX {{ light.dmxStart }} → {{ light.dmxEnd }}</span
            ></span
          >
          <span v-else class="muted head-sub">Lyre introuvable</span>
          <h1 class="h1">Test libre</h1>
        </div>
      </div>
      <span class="badge"
        ><span class="dot dot-accent"></span>Envoi direct · hors animation</span
      >
    </header>

    <div class="layout">
      <!-- Output preview -->
      <section class="card stack preview">
        <h2 class="h2">Aperçu de la sortie</h2>
        <div class="stage preview-stage">
          <span class="halo" :style="halo"></span>
          <img :src="lightImg" alt="Lyre testée" />
        </div>
        <dl class="tiles">
          <div class="card-inset">
            <dt>Couleur</dt>
            <dd class="mono row">
              <span class="chip" :style="{ background: live.color }"></span
              >{{ live.color }}
            </dd>
          </div>
          <div class="card-inset">
            <dt>Pan</dt>
            <dd class="mono">{{ live.pan }}</dd>
          </div>
          <div class="card-inset">
            <dt>Tilt</dt>
            <dd class="mono">{{ live.tilt }}</dd>
          </div>
        </dl>
        <p v-if="!dmx.connected" class="ko">Interface DMX déconnectée</p>
      </section>

      <div class="cards">
        <!-- Color -->
        <section class="card stack">
          <h2 class="h2">Couleur</h2>
          <div class="row wrap swatches">
            <button
              v-for="[hex, label] in SWATCHES"
              :key="hex"
              type="button"
              class="swatch"
              :class="{ 'is-active': hex === color }"
              :style="{ background: hex }"
              :aria-label="label"
              :aria-pressed="hex === color"
              @click="
                color = hex;
                sendColor();
              "
            ></button>
          </div>
          <div class="row">
            <label class="custom"
              >Personnalisée
              <input v-model="color" type="color" @change="sendColor()" />
            </label>
            <button type="button" class="btn btn-primary" @click="sendColor()">
              Envoyer la couleur
            </button>
          </div>
          <button
            type="button"
            class="btn btn-ghost"
            @click="sendColor('#000000')"
          >
            Éteindre la couleur
          </button>
        </section>

        <!-- Pan / Tilt -->
        <section class="card stack">
          <h2 class="h2">Pan et tilt</h2>
          <div class="axis">
            <label for="pan" class="axis-label"
              ><span>Pan</span
              ><span class="mono muted small">0 → 255</span></label
            >
            <div class="row">
              <input
                id="pan"
                v-model.number="pan"
                class="input mono"
                type="number"
                min="0"
                max="255"
                @change="sendPan()"
              />
              <button type="button" class="btn" @click="sendPan(random())">
                Pan aléatoire
              </button>
            </div>
          </div>
          <div class="axis">
            <label for="tilt" class="axis-label"
              ><span>Tilt</span
              ><span class="mono muted small">0 → 255</span></label
            >
            <div class="row">
              <input
                id="tilt"
                v-model.number="tilt"
                class="input mono"
                type="number"
                min="0"
                max="255"
                @change="sendTilt()"
              />
              <button type="button" class="btn" @click="sendTilt(random())">
                Tilt aléatoire
              </button>
            </div>
          </div>
        </section>

        <!-- Saved positions of this light -->
        <section class="card stack">
          <div class="row section-head">
            <h2 class="h2">Positions</h2>
            <RouterLink
              :to="{ path: '/positions', query: { light: lightId } }"
              class="small-link"
              >Configurer →
            </RouterLink>
          </div>
          <p v-if="!positions.length" class="muted small">
            Aucune position. Créez-en une dans « Configurer ».
          </p>
          <div class="pos-list">
            <button
              v-for="p in positions"
              :key="p.id"
              type="button"
              class="pos-row"
              :disabled="p.pan === null"
              :title="
                p.pan === null
                  ? 'Position pas encore réglée pour cette lyre'
                  : `Aller à ${p.name}`
              "
              @click="gotoPosition(p)"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <circle
                  cx="8"
                  cy="8"
                  r="6"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                />
                <circle cx="8" cy="8" r="1.8" fill="currentColor" />
              </svg>
              <span class="pos-name"
                >{{ p.name }}{{ p.isDefault ? " (Défaut)" : "" }}</span
              >
              <span class="mono muted small">{{
                p.pan === null ? "Non définie" : `P${p.pan} · T${p.tilt}`
              }}</span>
            </button>
          </div>
        </section>

        <!-- Animations -->
        <section class="card stack">
          <div class="row section-head">
            <h2 class="h2">Animations</h2>
            <span v-if="playingHere" class="badge small"
              ><span class="dot dot-success"></span>En cours ·
              {{ playingHere.name }}</span
            >
          </div>
          <div role="radiogroup" aria-label="Animations" class="anim-list">
            <button
              v-for="a in animations"
              :key="a.id"
              type="button"
              role="radio"
              class="row-select"
              :aria-checked="a.id === selectedAnimId"
              @click="selectedAnimId = a.id"
            >
              <span class="radio"></span>{{ a.name }}
            </button>
          </div>
          <p v-if="!animations.length" class="muted small">
            Aucune animation. Créez-en une depuis le tableau de bord.
          </p>
          <button
            type="button"
            class="btn"
            :class="{ 'btn-danger': playingHere }"
            :disabled="!playingHere && !selectedAnimId"
            @click="toggleAnimation"
          >
            <svg
              v-if="!playingHere"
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
            <svg
              v-else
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
            {{ playingHere ? "Stopper l'animation" : "Démarrer l'animation" }}
          </button>
        </section>

        <!-- Gamepad -->
        <section class="card stack">
          <div class="row section-head">
            <h2 class="h2">État de la manette</h2>
            <span class="badge small">
              <span
                class="dot"
                :class="isControllerConnected ? 'dot-success' : 'dot-danger'"
              ></span>
              {{
                isControllerConnected ? "Connectée" : "Manette non connectée"
              }}
            </span>
          </div>
          <Gamepad :pad="isControllerConnected ? pad : null" />
          <label class="row toggle">
            <input
              v-model="isStaticModeEnabled"
              type="checkbox"
              @change="sendIntensityMode"
            />
            Mode statique (RT relâchée = lumière allumée)
          </label>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page-root {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.head-left {
  gap: 12px;
}

.head-img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}

.head-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.head-sub {
  font-size: 12px;
}

.layout {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  padding: 24px;
  flex: 1;
  align-items: flex-start;
}

.preview {
  flex: 1 1 320px;
  max-width: 400px;
}

.cards {
  flex: 999 1 560px;
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 16px;
  align-content: start;
}

.section-head {
  justify-content: space-between;
}

.small-13 {
  font-size: 13px;
}

.ko {
  color: var(--c-danger-text);
  font-size: 13px;
}

/* Preview */
.preview-stage {
  height: 296px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.halo {
  position: absolute;
  width: 280px;
  height: 280px;
  border-radius: 50%;
  opacity: 0.55;
  transition: background 150ms linear;
}

.preview-stage img {
  position: relative;
  width: 192px;
  height: 192px;
  object-fit: contain;
}

.tiles {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.tiles div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tiles dt {
  font-size: 12px;
  color: var(--c-text-muted);
}

.tiles dd {
  margin: 0;
  font-size: 13px;
}

.chip {
  width: 12px;
  height: 12px;
  flex: none;
  border-radius: 3px;
  box-shadow: inset 0 0 0 1px rgba(238, 236, 232, 0.16);
}

/* Color */
.swatches {
  gap: 8px;
}

.swatch {
  width: 40px;
  height: 40px;
  border-radius: var(--r-md);
  border: 0;
  cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(238, 236, 232, 0.12);
}

.swatch.is-active {
  box-shadow:
    0 0 0 2px var(--c-surface),
    0 0 0 4px var(--c-text);
}

.custom {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  height: 40px;
  padding: 0 4px 0 12px;
  border-radius: var(--r-md);
  background: var(--c-bg);
  border: 1px solid var(--c-border-strong);
  font-size: 13px;
  color: var(--c-text-2);
}

.custom input {
  margin-left: auto;
  width: 40px;
  height: 32px;
  border: 0;
  padding: 0;
  background: transparent;
}

/* Pan / Tilt */
.axis {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.axis-label {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
  color: var(--c-text-2);
}

.axis .input {
  flex: 1;
}

/* Positions */
.small-link {
  font-size: 13px;
  text-decoration: none;
}

.pos-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pos-row {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: var(--r-md);
  background: transparent;
  border: 1px solid transparent;
  color: var(--c-text-muted);
  cursor: pointer;
  transition: box-shadow 160ms var(--ease);
}

.pos-row:hover:not(:disabled) {
  box-shadow: inset 0 0 0 100px rgba(238, 236, 232, 0.05);
}

.pos-row:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.pos-name {
  flex: 1;
  text-align: left;
  font-size: 14px;
  color: var(--c-text);
}

/* Gamepad */
.toggle {
  gap: 8px;
  font-size: 13px;
  color: var(--c-text-2);
  cursor: pointer;
}

.toggle input {
  width: 16px;
  height: 16px;
  accent-color: var(--c-accent);
}
.anim-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
</style>
