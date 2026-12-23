<script setup lang="ts">
import type Light from "../../../shared/types/lights";
import lightImg from "@renderer/assets/light.png";
import { ipcErrorMessage } from "@renderer/utils/dmx";
import { DMX_CHANNELS, FIXTURE_CHANNELS } from "../../../shared/dmx";
import {
  isValidLight,
  nextFreeChannel,
  overlapping,
} from "../../../shared/lights";
import { computed, onMounted, reactive, ref } from "vue";
import { useRouter } from "vue-router";

const router = useRouter();
const lights = ref<Light[]>([]);
const form = reactive({ name: "", dmxStart: 1, dmxEnd: FIXTURE_CHANNELS });
const error = ref("");

const span = computed(() => Math.max(0, form.dmxEnd - form.dmxStart + 1));
const conflicts = computed(() => overlapping(lights.value, form));
const valid = computed(() => isValidLight(form));
const nextFree = computed(() => nextFreeChannel(lights.value));

// Universe occupancy bar: zoomed on the used part of the universe (at least 1–128).
const barEnd = computed(() =>
  Math.min(
    DMX_CHANNELS,
    Math.ceil(
      Math.max(128, form.dmxEnd, ...lights.value.map((l) => l.dmxEnd)) / 64,
    ) * 64,
  ),
);
const segment = (start: number, end: number): Record<string, string> => ({
  left: `${((start - 1) / barEnd.value) * 100}%`,
  width: `${((end - start + 1) / barEnd.value) * 100}%`,
});

onMounted(async () => {
  lights.value = await window.api.getAllLights();
  const start = nextFree.value;
  Object.assign(form, {
    name: `Lyre ${lights.value.length + 1}`,
    dmxStart: start,
    dmxEnd: Math.min(DMX_CHANNELS, start + FIXTURE_CHANNELS - 1),
  });
});

async function save(): Promise<void> {
  error.value = "";
  try {
    const light = await window.api.addLight({
      name: form.name.trim(),
      dmxStart: form.dmxStart,
      dmxEnd: form.dmxEnd,
    });
    router.push({ path: "/", query: { light: light.id } });
  } catch (e) {
    error.value = ipcErrorMessage(e);
  }
}
</script>

<template>
  <div class="backdrop">
    <form class="dialog" aria-labelledby="reg-title" @submit.prevent="save">
      <div class="dialog-head">
        <div class="head-text">
          <h1 id="reg-title" class="title">Enregistrer une lyre</h1>
          <p class="text-2">
            Ordre dans la chaîne, nom et plage d'adresses DMX
          </p>
        </div>
        <RouterLink to="/" class="btn btn-icon close" aria-label="Fermer">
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
        </RouterLink>
      </div>

      <div class="dialog-body">
        <!-- Identity -->
        <div class="identity">
          <div class="img-col">
            <div class="light-img">
              <img :src="lightImg" alt="Image par défaut d'une lyre" />
            </div>
            <!-- Squelette : changement d'image pas encore branché -->
            <button type="button" class="btn btn-ghost btn-sm">
              Changer l'image
            </button>
          </div>
          <div class="identity-fields">
            <!-- Squelette : ordre pas encore géré, la lyre est ajoutée en fin de chaîne -->
            <label class="field"
              >Ordre de la lyre
              <select class="input" disabled>
                <option>{{ lights.length + 1 }} — en fin de chaîne</option>
              </select>
              <span class="field-hint"
                >Détermine sa place dans la liste et l'ordre de câblage
                DMX</span
              >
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
          </div>
        </div>

        <!-- DMX addressing -->
        <div class="stack dmx">
          <div class="row wrap section-head">
            <h2 class="h2">Paramètres DMX</h2>
            <span class="muted small-13"
              >Prochain canal libre
              <span class="mono next">{{ nextFree }}</span></span
            >
          </div>
          <div class="dmx-grid">
            <label class="field"
              >Début du canal DMX
              <input
                v-model.number="form.dmxStart"
                class="input mono"
                type="number"
                min="1"
                :max="DMX_CHANNELS"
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
                :max="DMX_CHANNELS"
                required
              />
            </label>
            <div class="field">
              Nombre de canaux
              <div class="readonly mono">{{ span }}</div>
            </div>
          </div>

          <!-- Universe occupancy -->
          <div class="occupancy">
            <div class="row section-head small">
              <span>Occupation de l'univers</span
              ><span class="mono">1 → {{ barEnd }}</span>
            </div>
            <div
              class="bar"
              role="img"
              :aria-label="`Plage ${form.dmxStart} à ${form.dmxEnd} sur l'univers DMX`"
            >
              <span
                v-for="l in lights"
                :key="l.id"
                class="seg seg-existing"
                :style="segment(l.dmxStart, l.dmxEnd)"
              ></span>
              <span
                v-if="valid"
                class="seg seg-new"
                :class="{ 'seg-conflict': conflicts.length }"
                :style="segment(form.dmxStart, form.dmxEnd)"
                >{{ lights.length + 1 }}</span
              >
            </div>
            <div class="row wrap legend">
              <span class="row"
                ><span class="swatch swatch-existing"></span>Lyres existantes
                <span class="mono muted">{{ lights.length }}</span></span
              >
              <span class="row"
                ><span class="swatch swatch-new"></span>Nouvelle lyre
                <span class="mono muted"
                  >{{ form.dmxStart }} → {{ form.dmxEnd }}</span
                ></span
              >
              <span v-if="!conflicts.length" class="row ok">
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
                  <path d="M3.5 8.5l3 3 6-7" />
                </svg>
                Aucun chevauchement
              </span>
              <span v-else class="ko"
                >Chevauche {{ conflicts.map((l) => l.name).join(", ") }}</span
              >
            </div>
          </div>
        </div>
        <p v-if="error" class="ko" role="alert">{{ error }}</p>
      </div>

      <div class="dialog-foot">
        <RouterLink to="/" class="btn btn-ghost">Annuler</RouterLink>
        <button type="submit" class="btn btn-primary" :disabled="!valid">
          Enregistrer la lyre
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.backdrop {
  min-height: 100vh;
  background: var(--c-bg-deep);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 16px;
}
.dialog {
  width: 100%;
  max-width: 720px;
  border-radius: var(--r-xl);
  background: var(--c-surface);
  border: 1px solid var(--c-border);
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.5);
  overflow: hidden;
}
.dialog-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 24px;
}
.close {
  width: 32px;
  height: 32px;
  border: 0;
}
.head-text {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.title {
  font-size: 20px;
  line-height: 1.3;
  font-weight: 500;
}
.text-2 {
  font-size: 14px;
  color: var(--c-text-2);
}
.dialog-body {
  padding: 0 24px 24px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px 24px;
  border-top: 1px solid var(--c-border);
  background: var(--c-bg);
}
.identity {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
}
.img-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.identity-fields {
  flex: 1 1 320px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.light-img {
  width: 144px;
  height: 144px;
  border-radius: var(--r-lg);
  background: var(--c-bg-deep);
  border: 1px solid var(--c-border);
  display: flex;
  align-items: center;
  justify-content: center;
}
.light-img img {
  width: 128px;
  height: 128px;
  object-fit: contain;
}
.dmx {
  padding-top: 24px;
  border-top: 1px solid var(--c-border);
}
.section-head {
  justify-content: space-between;
  align-items: baseline;
}
.small-13 {
  font-size: 13px;
}
.next {
  color: var(--c-text);
}
.dmx-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
}
.readonly {
  height: 40px;
  padding: 0 12px;
  border-radius: var(--r-md);
  background: var(--c-surface-2);
  display: flex;
  align-items: center;
  font-size: 14px;
  color: var(--c-text);
}
.occupancy {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: var(--r-lg);
  background: var(--c-bg);
  border: 1px solid var(--c-border);
}
.small {
  font-size: 12px;
  color: var(--c-text-muted);
}
.bar {
  position: relative;
  height: 32px;
  border-radius: var(--r-xs);
  background: var(--c-bg-deep);
  overflow: hidden;
}
.seg {
  position: absolute;
  top: 0;
  bottom: 0;
  border-right: 2px solid var(--c-bg);
}
.seg-existing {
  background: var(--c-surface-4);
}
.seg-new {
  background: var(--c-accent);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--c-accent-contrast);
}
.seg-conflict {
  background: var(--c-danger);
}
.legend {
  gap: 16px;
  font-size: 12px;
  color: var(--c-text-2);
}
.swatch {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}
.swatch-existing {
  background: var(--c-surface-4);
}
.swatch-new {
  background: var(--c-accent);
}
.ok {
  gap: 4px;
  color: var(--c-success);
}
.ko {
  color: var(--c-danger-text);
  font-size: 13px;
}
</style>
