<script setup lang="ts">
import Gamepad from "@renderer/components/Gamepad.vue";
import BlockPalette from "@renderer/components/animation/BlockPalette.vue";
import ScriptBlock from "@renderer/components/animation/ScriptBlock.vue";
import {
  isBlockType,
  newAction,
  stepSeconds,
  type BlockType,
} from "@renderer/components/animation/blocks";
import "@renderer/components/animation/blocks.css";
import usePlayingAnimations from "@renderer/composables/usePlayingAnimations";
import { ipcErrorMessage } from "@renderer/utils/dmx";
import { Action, Step } from "../../../shared/types/animations";
import Light from "../../../shared/types/lights";
import { Position } from "../../../shared/types/positions";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();

// A row of the script is one step; a "par" row is an "En même temps" group (its actions run together).
type Row = { id: number; par: boolean; actions: Action[] };
let nextRowId = 0;
const toRow = (actions: Action[], par = actions.length > 1): Row => ({
  id: nextRowId++,
  par,
  actions,
});

const animationId = ref(String(route.query.animationId ?? ""));
const name = ref("");
const loop = ref(false);
const rows = ref<Row[]>([]);
// Global positions: the light (and its pan/tilt) only matters once the animation is sent to it.
const positions = ref<Position[]>([]);
const lights = ref<Light[]>([]);

// ---------- Unsaved changes ----------
const snapshot = (): string =>
  JSON.stringify([
    name.value,
    loop.value,
    rows.value.map((r) => [r.par, r.actions]),
  ]);
const saved = ref(snapshot());
const dirty = computed(() => snapshot() !== saved.value);
const isNew = computed(() => !animationId.value);
const blockCount = computed(() =>
  rows.value.reduce((n, r) => n + r.actions.length, 0),
);
const canSave = computed(
  () =>
    dirty.value &&
    name.value.trim().length > 0 &&
    (!isNew.value || blockCount.value > 0),
);
const totalSeconds = computed(() =>
  rows.value.reduce((t, r) => t + stepSeconds(r.actions, r.par), 0),
);
const stats = computed(() => {
  const n = blockCount.value;
  return `${n} bloc${n > 1 ? "s" : ""} · ≈ ${totalSeconds.value.toFixed(1).replace(".", ",")} s`;
});

onMounted(async () => {
  [lights.value, positions.value] = await Promise.all([
    window.api.getAllLights(),
    window.api.getAllPositions(),
  ]);

  if (animationId.value) {
    const animation = await window.api.getAnimation(animationId.value);
    if (animation) {
      name.value = animation.name;
      loop.value = animation.loop;
      rows.value = animation.steps.map((s) => toRow(s));
    }
  }
  saved.value = snapshot();
});

// ---------- Editing ----------
function addBlock(type: BlockType, row?: Row): void {
  if (type === "par") {
    rows.value.push(toRow([], true));
    return;
  }
  const action = newAction(type, positions.value[0]?.id);
  if (row) row.actions.push(action);
  else rows.value.push(toRow([action], false));
}

// Palette blocks carry their type in the drag data.
function onDrop(e: DragEvent, row?: Row): void {
  const type = e.dataTransfer?.getData("text/plain") ?? "";
  if (isBlockType(type)) addBlock(type, row?.par ? row : undefined);
}

function removeAction(row: Row, index: number): void {
  row.actions.splice(index, 1);
  if (!row.par && !row.actions.length) removeRow(row);
}

function removeRow(row: Row): void {
  rows.value = rows.value.filter((r) => r !== row);
}

// ---------- Save / send ----------
// IPC uses structured clone, which rejects Vue's reactive proxies: send a plain copy.
const steps = (): Step[] =>
  JSON.parse(
    JSON.stringify(
      rows.value.filter((r) => r.actions.length).map((r) => r.actions),
    ),
  );

const toast = ref("");
let toastTimer: ReturnType<typeof setTimeout> | undefined;

const saveError = ref("");

/** Returns false when the main process refuses the animation (e.g. an "Aller à" without a position). */
async function save(): Promise<boolean> {
  const animation = {
    name: name.value.trim(),
    loop: loop.value,
    steps: steps(),
  };
  const created = isNew.value;
  try {
    if (created)
      animationId.value = await window.api.createAnimation(animation);
    else
      await window.api.saveAnimation({ ...animation, id: animationId.value });
  } catch (e) {
    saveError.value = ipcErrorMessage(e);
    return false;
  }
  saveError.value = "";
  saved.value = snapshot();
  flash(created ? "Animation créée" : "Modifications enregistrées");
  return true;
}

function flash(msg: string): void {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = ""), 4000);
}

// The animation belongs to no light: the target is picked when sending it.
const { playing, refresh: refreshPlaying } = usePlayingAnimations();
const target = ref<Light | null>(null);
const isPlaying = computed(
  () =>
    !!target.value &&
    playing.value.get(target.value.id)?.id === animationId.value,
);
// Sending saves first when needed, so it needs what saving needs.
const canSend = computed(
  () =>
    blockCount.value > 0 && (dirty.value || isNew.value ? canSave.value : true),
);

const sendOpen = ref(false);
const sendBtn = ref<HTMLButtonElement | null>(null);
const sendMenu = ref<HTMLElement | null>(null);

async function toggleSend(): Promise<void> {
  sendOpen.value = !sendOpen.value;
  if (!sendOpen.value) return;
  await nextTick();
  sendMenu.value?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
}

function closeSend(refocus = false): void {
  sendOpen.value = false;
  if (refocus) sendBtn.value?.focus();
}

function onMenuKey(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    e.preventDefault();
    closeSend(true);
    return;
  }
  const items = [
    ...(sendMenu.value?.querySelectorAll<HTMLElement>('[role="menuitem"]') ??
      []),
  ];
  const i = items.indexOf(document.activeElement as HTMLElement);
  const next =
    e.key === "ArrowDown"
      ? (i + 1) % items.length
      : e.key === "ArrowUp"
        ? (i - 1 + items.length) % items.length
        : e.key === "Home"
          ? 0
          : e.key === "End"
            ? items.length - 1
            : -1;
  if (next >= 0 && items[next]) {
    e.preventDefault();
    items[next].focus();
  }
}

function sendStatus(light: Light): string {
  const run = playing.value.get(light.id);
  if (!run) return "Libre";
  return run.id === animationId.value
    ? "Joue déjà cette animation"
    : `Joue « ${run.name} » · sera remplacée`;
}

async function sendTo(light: Light): Promise<void> {
  closeSend();
  if ((dirty.value || isNew.value) && !(await save())) return;
  window.api.startAnimation(animationId.value, light.id);
  target.value = light;
  await refreshPlaying();
  flash(`Envoyée sur ${light.name}`);
}

function stopPlay(): void {
  if (target.value) window.api.stopAnimationByLightId(target.value.id);
  target.value = null;
  refreshPlaying();
}

onBeforeUnmount(() => {
  clearTimeout(toastTimer);
  if (isPlaying.value) stopPlay();
});

// ---------- Leaving with unsaved changes ----------
const leaveDialog = ref<HTMLDialogElement | null>(null);
let leaveTo = "";
let leaveConfirmed = false;

onBeforeRouteLeave((to) => {
  if (!dirty.value || leaveConfirmed) return true;
  leaveTo = to.fullPath;
  leaveDialog.value?.showModal();
  return false;
});

function leave(): void {
  leaveConfirmed = true;
  leaveDialog.value?.close();
  router.push(leaveTo);
}

function onDialogClick(e: MouseEvent): void {
  if (e.target === leaveDialog.value) leaveDialog.value?.close(); // backdrop
}
</script>

<template>
  <div class="page-root">
    <header class="app-header">
      <div class="row head-left">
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
        <div class="head-text">
          <span class="head-sub">
            <span class="mode">{{
              isNew ? "Nouvelle animation" : "Modification"
            }}</span>
            {{
              isPlaying ? `En test sur ${target?.name}` : "Non liée à une lyre"
            }}
          </span>
          <label class="title-label">
            <span class="sr-only">Nom de l'animation</span>
            <input
              v-model="name"
              type="text"
              class="title-in"
              placeholder="Nom de l'animation"
              maxlength="100"
            />
          </label>
        </div>
      </div>
      <div class="row wrap head-actions">
        <span class="mono muted small">{{ stats }}</span>
        <div class="send">
          <button
            v-if="isPlaying"
            type="button"
            class="btn btn-danger"
            @click="stopPlay"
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
            Arrêter sur {{ target?.name }}
          </button>
          <button
            v-else
            ref="sendBtn"
            type="button"
            class="btn send-btn"
            aria-haspopup="menu"
            :aria-expanded="sendOpen"
            aria-controls="send-menu"
            :disabled="!canSend"
            @click="toggleSend"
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
              <path d="M14 2 7 9" />
              <path d="M14 2 9.5 14 7 9 2 6.5z" />
            </svg>
            Envoyer sur…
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
              <path d="M4.5 6.5 8 10l3.5-3.5" />
            </svg>
          </button>
          <template v-if="sendOpen">
            <div
              class="send-scrim"
              aria-hidden="true"
              @click="closeSend()"
            ></div>
            <div
              id="send-menu"
              ref="sendMenu"
              role="menu"
              aria-labelledby="send-label"
              class="send-menu"
              @keydown="onMenuKey"
            >
              <p id="send-label" class="muted small send-label">
                Envoyer
                {{ name.trim() ? `« ${name.trim()} »` : "l'animation" }} sur
              </p>
              <button
                v-for="l in lights"
                :key="l.id"
                type="button"
                role="menuitem"
                class="send-item"
                @click="sendTo(l)"
              >
                <span
                  class="send-dot"
                  :class="{ on: playing.has(l.id) }"
                ></span>
                <span class="send-text">
                  <span class="send-name">{{ l.name }}</span>
                  <span
                    class="small"
                    :class="playing.has(l.id) ? 'text-warn' : 'muted'"
                    >{{ sendStatus(l) }}</span
                  >
                </span>
              </button>
              <p v-if="!lights.length" class="muted small send-label">
                Aucune lyre enregistrée
              </p>
            </div>
          </template>
        </div>
        <button
          type="button"
          class="btn btn-light"
          :disabled="!canSave"
          @click="save"
        >
          {{ isNew ? "Créer l'animation" : "Enregistrer les modifications" }}
        </button>
      </div>
    </header>
    <p v-if="saveError" class="save-error" role="alert">{{ saveError }}</p>

    <div class="layout">
      <BlockPalette @add="addBlock" />

      <!-- Script -->
      <main class="script">
        <div class="row wrap section-head">
          <h2 class="h2">Script</h2>
          <div class="row">
            <button
              type="button"
              class="btn btn-sm loop"
              :class="{ on: loop }"
              :aria-pressed="loop"
              @click="loop = !loop"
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
                <path d="M11 2.5l2 2-2 2" />
                <path d="M3 7.5v-1a2 2 0 0 1 2-2h8" />
                <path d="M5 13.5l-2-2 2-2" />
                <path d="M13 8.5v1a2 2 0 0 1-2 2H3" />
              </svg>
              Répéter en boucle
            </button>
            <button
              type="button"
              class="btn btn-sm btn-ghost"
              @click="rows = []"
            >
              Vider
            </button>
          </div>
        </div>

        <div class="canvas" @dragover.prevent @drop.prevent="onDrop($event)">
          <div class="block hat hat-start">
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
            Quand l'animation démarre
          </div>

          <div
            v-for="row in rows"
            :key="row.id"
            :class="row.par ? 'par' : 'single'"
            @dragover.prevent
            @drop.prevent.stop="onDrop($event, row)"
          >
            <div v-if="row.par" class="par-head">
              <span class="row">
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
                </svg>
                En même temps
              </span>
              <button
                type="button"
                class="par-remove"
                aria-label="Supprimer le groupe"
                @click="removeRow(row)"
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
                  <path d="M4 4l8 8M12 4l-8 8" />
                </svg>
              </button>
            </div>
            <div class="row wrap">
              <ScriptBlock
                v-for="(action, i) in row.actions"
                :key="i"
                :action="action"
                :positions="positions"
                @update="row.actions[i] = $event"
                @remove="removeAction(row, i)"
              />
              <span v-if="row.par" class="par-drop">Déposez un bloc ici</span>
            </div>
          </div>

          <div class="drop-hint">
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
            {{
              rows.length
                ? "Déposez un bloc pour l'ajouter à la suite"
                : "Déposez un premier bloc ici, ou cliquez sur un bloc de la palette"
            }}
          </div>
          <div v-if="loop" class="block hat hat-end">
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
              <path d="M11 2.5l2 2-2 2" />
              <path d="M3 7.5v-1a2 2 0 0 1 2-2h8" />
              <path d="M5 13.5l-2-2 2-2" />
              <path d="M13 8.5v1a2 2 0 0 1-2 2H3" />
            </svg>
            Recommencer depuis le début
          </div>
        </div>
      </main>

      <!-- Gamepad recording (skeleton: display only) -->
      <aside class="record" aria-label="Enregistrement à la manette">
        <div class="stack record-head">
          <h2 class="h2">Enregistrer à la manette</h2>
          <p class="text-2 small-13">
            Chaque mouvement est transcrit en bloc et ajouté à la fin du script
          </p>
        </div>
        <button type="button" class="btn btn-lg">
          <span class="rec-dot"></span>Démarrer l'enregistrement
        </button>
        <Gamepad :pad="null" />
        <div class="stack transcript">
          <h3 class="eyebrow">Transcription</h3>
          <div class="transcript-box">
            <span class="muted small-13"
              >Aucun mouvement enregistré pour l'instant</span
            >
          </div>
        </div>
      </aside>
    </div>

    <!-- Leaving with unsaved changes -->
    <dialog
      ref="leaveDialog"
      class="dialog"
      aria-labelledby="leave-title"
      aria-describedby="leave-body"
      @click="onDialogClick"
    >
      <div class="stack dialog-body">
        <div class="stack dialog-text">
          <h2 id="leave-title" class="h1">Quitter sans enregistrer ?</h2>
          <p id="leave-body" class="text-2">
            {{
              isNew
                ? "La nouvelle animation n'a pas encore été créée. Son nom et ses blocs seront perdus."
                : `Les modifications apportées à « ${name} » seront perdues.`
            }}
          </p>
        </div>
        <div class="row wrap dialog-actions">
          <button
            type="button"
            class="btn btn-ghost"
            autofocus
            @click="leaveDialog?.close()"
          >
            Continuer l'édition
          </button>
          <button type="button" class="btn leave" @click="leave">
            Quitter sans enregistrer
          </button>
        </div>
      </div>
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
.page-root {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.head-left {
  gap: 12px;
}

.head-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.head-sub {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--c-text-muted);
}

.mode {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: var(--r-xs);
  background: var(--c-surface-2);
  color: var(--c-text);
  font-weight: 500;
}

.title-label {
  display: flex;
  align-items: center;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}

.title-in {
  height: 28px;
  width: 300px;
  max-width: 60vw;
  padding: 0 8px;
  margin-left: -8px;
  border-radius: var(--r-sm);
  background: transparent;
  border: 1px solid transparent;
  color: var(--c-text);
  font-size: 18px;
  font-weight: 500;
}

.title-in:hover,
.title-in:placeholder-shown {
  border-color: var(--c-border-strong);
}

.head-actions {
  gap: 12px;
}
.save-error {
  padding: 12px 24px;
  background: var(--c-danger-bg);
  border-bottom: 1px solid var(--c-danger-border);
  color: var(--c-danger-text);
  font-size: 14px;
}
.send {
  position: relative;
}
.send-btn {
  padding: 0 12px 0 16px;
}
.send-scrim {
  position: fixed;
  inset: 0;
  z-index: 40;
}
.send-menu {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  z-index: 50;
  width: 340px;
  max-width: calc(100vw - 32px);
  padding: 8px;
  border-radius: var(--r-lg);
  background: var(--c-surface);
  border: 1px solid rgba(238, 236, 232, 0.1);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.send-label {
  padding: 8px 8px 6px;
}
.send-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 52px;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--c-text);
  text-align: left;
  cursor: pointer;
  transition: box-shadow 160ms var(--ease);
}
.send-item:hover,
.send-item:focus-visible {
  box-shadow: inset 0 0 0 100px rgba(238, 236, 232, 0.05);
}
.send-dot {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: var(--c-surface-4);
}
.send-dot.on {
  background: var(--c-success);
}
.send-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.send-name {
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.text-warn {
  color: #f3c27a;
}

.text-2 {
  color: var(--c-text-2);
}

.small-13 {
  font-size: 13px;
  line-height: 20px;
}

.section-head {
  justify-content: space-between;
  gap: 12px;
}

.layout {
  display: flex;
  flex-wrap: wrap;
  flex: 1;
}

/* Script */
.script {
  flex: 999 1 520px;
  min-width: 0;
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.loop.on {
  background: var(--c-surface-2);
  border-color: rgba(92, 199, 154, 0.4);
  color: #7fd6b0;
}

.canvas {
  flex: 1;
  min-height: 640px;
  padding: 24px;
  border-radius: var(--r-xl);
  background-color: var(--c-bg-deep);
  background-image: radial-gradient(
    rgba(238, 236, 232, 0.07) 1px,
    transparent 1px
  );
  background-size: 24px 24px;
  border: 1px solid var(--c-border);
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.hat {
  --cat-bg: #5cc79a;
  --cat-fg: #062016;
  padding: 0 16px;
}

.hat::before {
  display: none;
}

.hat-start {
  min-height: 44px;
  border-radius: 16px 16px 8px 8px;
}

.hat-end {
  margin-top: 4px;
  border-radius: 8px 8px 16px 16px;
}

.single {
  display: flex;
}

/* "En même temps" group */
.par {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 12px 12px;
  border-radius: var(--r-lg);
  background: rgba(92, 199, 154, 0.07);
  border: 1px solid rgba(92, 199, 154, 0.32);
}

.par-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 12px;
  font-weight: 500;
  color: #7fd6b0;
}

.par-remove {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  color: #7fd6b0;
  cursor: pointer;
}

.par-remove:hover {
  box-shadow: inset 0 0 0 100px rgba(238, 236, 232, 0.05);
}

.par-drop {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 12px;
  border-radius: var(--r-md);
  border: 1px dashed rgba(92, 199, 154, 0.4);
  color: #7fd6b0;
  font-size: 13px;
}

.drop-hint {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 12px;
  margin-top: 4px;
  border-radius: var(--r-md);
  border: 1px dashed rgba(238, 236, 232, 0.16);
  color: var(--c-text-muted);
  font-size: 13px;
}

/* Recording */
.record {
  flex: 1 1 440px;
  max-width: 448px;
  padding: 24px 20px;
  border-left: 1px solid var(--c-border);
  background: var(--c-bg-deep);
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.record-head {
  gap: 4px;
}

.rec-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--c-danger);
}

.transcript {
  gap: 8px;
}

.transcript-box {
  min-height: 120px;
  padding: 12px;
  border-radius: var(--r-md);
  background: var(--c-bg);
  border: 1px solid var(--c-border);
}

/* Dialog */
.dialog {
  width: calc(100% - 32px);
  max-width: 440px;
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

.dialog-text {
  gap: 8px;
}

.dialog-text p {
  font-size: 14px;
  line-height: 1.5;
}

.dialog-actions {
  justify-content: flex-end;
}

.leave {
  border-color: transparent;
  background: #c9373c;
  color: #ffffff;
}

.leave:hover {
  filter: brightness(1.06);
}
</style>
