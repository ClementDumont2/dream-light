<script setup lang="ts">
import lightImg from "@renderer/assets/light.png";
import Gamepad from "@renderer/components/Gamepad.vue";
import { useGamepad } from "@renderer/composables/useGamepad";
import {
  PAN_DEGREES,
  TILT_DEGREES,
  ipcErrorMessage,
} from "@renderer/utils/dmx";
import { CHANNEL, channelValue } from "../../../shared/dmx";
import { DmxState } from "../../../shared/api";
import Light from "../../../shared/types/lights";
import { LightPosition } from "../../../shared/types/positions";
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

const route = useRoute();
const lightId = String(route.query.lightId);

const light = ref<Light | null>(null);
const order = ref(0);
const positions = ref<LightPosition[]>([]);
const selectedId = ref<string | null>(null);
const selected = computed(
  () => positions.value.find((p) => p.id === selectedId.value) ?? null,
);
const draft = ref("");
const error = ref("");
const saved = ref<{ name: string; pan: number; tilt: number } | null>(null);
const dmx = ref<DmxState>({ connected: false, channels: [] });

// Live beam = what the DMX interface is currently sending for this light.
const pan = computed(() =>
  light.value ? channelValue(dmx.value.channels, light.value, CHANNEL.pan) : 0,
);
const tilt = computed(() =>
  light.value ? channelValue(dmx.value.channels, light.value, CHANNEL.tilt) : 0,
);
// Typed values, kept in sync with the live beam (only when it changes, so typing isn't overwritten).
const panInput = ref(0);
const tiltInput = ref(0);
watch(pan, (v) => (panInput.value = v), { immediate: true });
watch(tilt, (v) => (tiltInput.value = v), { immediate: true });
const formatData = (v: number): number =>
  Math.max(0, Math.min(255, Math.round(v) || 0));
const resetSaved = (): void => {
  saved.value = null;
};

const toPoint = (p: number, t: number): Record<string, string> => ({
  left: `${(p / 255) * 100}%`,
  top: `${100 - (t / 255) * 100}%`,
});
const ghosts = computed(() =>
  positions.value.filter(
    (p) => p.id !== selectedId.value && p.pan !== null && p.tilt !== null,
  ),
);

async function loadPositions(): Promise<void> {
  positions.value = await window.api.getAllPositionsByLightId(lightId);
}

function pick(p: LightPosition): void {
  selectedId.value = p.id;
  saved.value = null;
  // Start from the saved pan/tilt when there is one, to adjust it rather than start over.
  window.api.goToPosition(p.id);
}

async function createPosition(): Promise<void> {
  error.value = "";
  const name = draft.value.trim();
  if (!name) return;
  try {
    const p = await window.api.addPosition(name);
    draft.value = "";
    await loadPositions();
    selectedId.value = p.id;
    saved.value = null;
  } catch (e) {
    error.value = ipcErrorMessage(e);
  }
}

async function validate(): Promise<void> {
  if (!selected.value || saved.value) return;
  error.value = "";
  const config = { pan: formatData(pan.value), tilt: formatData(tilt.value) };
  try {
    await window.api.savePositionConfig(lightId, selected.value.id, config);
    saved.value = { name: selected.value.name, ...config };
    await loadPositions();
    resetSaved();
  } catch (e) {
    error.value = ipcErrorMessage(e);
  }
}

async function makeDefault(): Promise<void> {
  if (!selected.value) return;
  error.value = "";
  try {
    await window.api.setDefaultPosition(selected.value.id);
    await loadPositions();
  } catch (e) {
    error.value = ipcErrorMessage(e);
  }
}

function setPan(pan: number): void {
  window.api.setPan(formatData(pan));
  resetSaved();
}

function setTilt(tilt: number): void {
  window.api.setTilt(formatData(tilt));
  resetSaved();
}

// Gamepad: the main process (test-state) moves the light; A (button 0) validates.
let aWasPressed = false;
const gamepadConnected = useGamepad((gp) => {
  window.api.sendControllerUpdate(
    [...gp.axes],
    gp.buttons.map((b) => b.value),
  );
  const aPressed = gp.buttons[0]?.pressed ?? false;
  if (aPressed && !aWasPressed) validate();
  aWasPressed = aPressed;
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
  await loadPositions();
  selectedId.value = positions.value[0]?.id ?? null;
  refreshDmx();
  dmxTimer = setInterval(refreshDmx, 100);
});
onUnmounted(() => clearInterval(dmxTimer));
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
          <h1 class="h1">Associer une position</h1>
        </div>
      </div>
      <span class="badge">
        <span
          class="dot"
          :class="gamepadConnected ? 'dot-success' : 'dot-danger'"
        ></span>
        {{
          gamepadConnected ? "Contrôle manette actif" : "Manette non connectée"
        }}
      </span>
    </header>

    <div class="layout">
      <!-- Positions -->
      <aside class="side stack">
        <h2 class="eyebrow"><span class="step">1</span>Choisir une position</h2>
        <div role="radiogroup" aria-label="Positions" class="pos-list">
          <p v-if="!positions.length" class="muted small">
            Aucune position. Créez-en une ci-dessous.
          </p>
          <button
            v-for="p in positions"
            :key="p.id"
            type="button"
            role="radio"
            class="row-select pos-row"
            :aria-checked="p.id === selectedId"
            @click="pick(p)"
          >
            <span class="radio"></span>
            <span class="pos-text">
              <span class="pos-name"
                >{{ p.name }}{{ p.isDefault ? " (Défaut)" : "" }}</span
              >
              <span class="mono muted small">{{
                p.pan === null
                  ? "Non définie pour cette lyre"
                  : `Pan ${p.pan} · Tilt ${p.tilt}`
              }}</span>
            </span>
          </button>
        </div>
        <button
          v-if="selected"
          type="button"
          class="btn btn-sm btn-ghost"
          :disabled="selected.isDefault"
          @click="makeDefault"
        >
          {{
            selected.isDefault
              ? `« ${selected.name} » est la position par défaut`
              : `Définir « ${selected.name} » par défaut`
          }}
        </button>
        <form class="new-pos" @submit.prevent="createPosition">
          <label for="newpos" class="new-pos-label">Nouvelle position</label>
          <div class="row">
            <input
              id="newpos"
              v-model="draft"
              class="input"
              type="text"
              maxlength="100"
              placeholder="Position joueur 3"
            />
            <button type="submit" class="btn" :disabled="!draft.trim()">
              Créer
            </button>
          </div>
        </form>
        <p v-if="error" class="ko" role="alert">{{ error }}</p>
      </aside>

      <!-- Capture -->
      <main class="main stack">
        <h2 class="eyebrow">
          <span class="step">2</span>Déplacer la lumière à la manette
          <template v-if="selected"
            ><span class="muted">·</span
            ><span class="current">{{ selected.name }}</span></template
          >
        </h2>

        <div class="capture">
          <section class="card field-card stack">
            <div class="row axis-labels">
              <span>Tilt ↑</span><span>Pan →</span>
            </div>
            <div
              class="stage field-area"
              role="img"
              :aria-label="`Faisceau : pan ${pan}, tilt ${tilt}`"
            >
              <span
                v-for="x in [25, 50, 75]"
                :key="'v' + x"
                class="grid-v"
                :style="{ left: `${x}%` }"
              ></span>
              <span
                v-for="y in [25, 50, 75]"
                :key="'h' + y"
                class="grid-h"
                :style="{ top: `${y}%` }"
              ></span>
              <span
                v-for="g in ghosts"
                :key="g.id"
                class="ghost"
                :style="toPoint(g.pan!, g.tilt!)"
                :title="g.name"
              ></span>
              <span class="glow" :style="toPoint(pan, tilt)"></span>
              <span class="beam" :style="toPoint(pan, tilt)"></span>
            </div>
            <div class="row wrap legend">
              <span class="row"
                ><span class="legend-beam"></span>Faisceau en direct</span
              >
              <span class="row"
                ><span class="legend-ghost"></span>Positions déjà
                enregistrées</span
              >
              <span v-if="!dmx.connected" class="ko"
                >Interface DMX déconnectée</span
              >
            </div>
          </section>

          <section class="values-col">
            <div class="values">
              <div class="card value-card">
                <div class="muted value-label">Pan</div>
                <input
                  v-model.number="panInput"
                  class="mono value"
                  type="number"
                  min="0"
                  max="255"
                  aria-label="Pan"
                  @change="setPan(panInput)"
                />
                <div class="mono muted value-deg">
                  {{ Math.round((pan / 255) * PAN_DEGREES) }}° /
                  {{ PAN_DEGREES }}°
                </div>
              </div>
              <div class="card value-card">
                <div class="muted value-label">Tilt</div>
                <input
                  v-model.number="tiltInput"
                  class="mono value"
                  type="number"
                  min="0"
                  max="255"
                  aria-label="Tilt"
                  @change="setTilt(tiltInput)"
                />
                <div class="mono muted value-deg">
                  {{ Math.round((tilt / 255) * TILT_DEGREES) }}° /
                  {{ TILT_DEGREES }}°
                </div>
              </div>
            </div>
            <!-- Squelette : manette pas encore affichée en direct ici -->
            <Gamepad :pad="null" />
          </section>
        </div>

        <!-- Validation -->
        <section class="card validate">
          <span v-if="saved" class="row ok">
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
              <circle cx="8" cy="8" r="6.5" />
              <path d="M5.5 8.25l1.75 1.75 3.25-3.5" />
            </svg>
            « {{ saved.name }} » enregistrée
            <span class="mono text-2"
              >pan {{ saved.pan }} · tilt {{ saved.tilt }}</span
            >
          </span>
          <span v-else class="row hint"
            ><span class="mono muted">3</span>Quand le faisceau est en place,
            validez ou appuyez sur <kbd>A</kbd></span
          >
          <div class="row">
            <button
              type="button"
              class="btn btn-ghost"
              :disabled="!saved"
              @click="saved = null"
            >
              Reprendre
            </button>
            <button
              type="button"
              class="btn btn-primary"
              :disabled="!selected || !!saved"
              @click="validate"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <path
                  d="M3 8.5l3 3L13 4.5"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                />
              </svg>
              Valider la position
            </button>
          </div>
        </section>
      </main>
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
}

.side {
  flex: 1 1 300px;
  max-width: 360px;
  gap: 12px;
}

.main {
  flex: 999 1 560px;
  min-width: 0;
  gap: 16px;
}

.current {
  color: var(--c-text);
}

.text-2 {
  color: var(--c-text-2);
}

.ok {
  color: var(--c-success);
}

.ko {
  color: var(--c-danger-text);
  font-size: 13px;
}

/* Positions list */
.pos-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pos-row {
  height: 56px;
}

.pos-text {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.pos-name {
  font-size: 14px;
  font-weight: 500;
}

.new-pos {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  padding-top: 16px;
  border-top: 1px solid var(--c-border);
}

.new-pos-label {
  font-size: 13px;
  color: var(--c-text-2);
}

.new-pos .input {
  flex: 1;
  background: var(--c-surface);
}

/* Capture */
.capture {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.field-card {
  flex: 3 1 420px;
  min-width: 0;
  gap: 12px;
}

.axis-labels {
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--c-text-muted);
}

.field-area {
  height: 320px;
}

.grid-v,
.grid-h {
  position: absolute;
  background: rgba(238, 236, 232, 0.04);
}

.grid-v {
  top: 0;
  bottom: 0;
  width: 1px;
}

.grid-h {
  left: 0;
  right: 0;
  height: 1px;
}

.ghost,
.glow,
.beam {
  position: absolute;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}

.ghost {
  width: 12px;
  height: 12px;
  border: 1.5px solid var(--c-text-2);
}

/* The halo is the light itself: the only coloured area of the screen. */
.glow {
  width: 160px;
  height: 160px;
  background: radial-gradient(
    circle,
    rgba(240, 160, 48, 0.32) 0%,
    rgba(240, 160, 48, 0) 70%
  );
  transition:
    left 100ms linear,
    top 100ms linear;
}

.beam {
  width: 16px;
  height: 16px;
  background: var(--c-accent);
  border: 2px solid #fbe3b8;
  transition:
    left 100ms linear,
    top 100ms linear;
}

.legend {
  gap: 16px;
  font-size: 12px;
  color: var(--c-text-2);
}

.legend-beam,
.legend-ghost {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend-beam {
  background: var(--c-accent);
}

.legend-ghost {
  border: 1.5px solid var(--c-text-2);
}

.values-col {
  flex: 2 1 300px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.values {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.value-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: var(--r-lg);
}

.value-label {
  font-size: 13px;
  color: var(--c-text-2);
}

.value {
  width: 100%;
  padding: 0;
  border: 0;
  border-bottom: 1px dashed var(--c-border-strong);
  background: transparent;
  color: var(--c-text);
  font-size: 32px;
  line-height: 1;
  font-weight: 500;
}

.value:focus {
  outline: none;
  border-bottom-color: var(--c-accent);
}

.value-deg {
  font-size: 12px;
}

/* Validation */
.validate {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 20px;
}

.validate .ok {
  gap: 8px;
  font-size: 14px;
}

.hint {
  font-size: 14px;
  color: var(--c-text-2);
}
</style>
