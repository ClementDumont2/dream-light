<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { DmxSettings } from "../../../shared/api";
import { ipcErrorMessage } from "@renderer/utils/dmx";

const settings = ref<DmxSettings>({ port: undefined, ports: [] });
const selected = ref("");
const connected = ref(false);
const busy = ref(false);
const error = ref("");

const isUnplugged = computed(
  () =>
    selected.value !== "" &&
    !settings.value.ports.some((p) => p.path === selected.value),
);

async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = "";
  try {
    await action();
  } catch (e) {
    error.value = ipcErrorMessage(e);
  } finally {
    connected.value = (await window.api.getDmxState()).connected;
    busy.value = false;
  }
}

const refresh = (): Promise<void> =>
  run(async () => {
    settings.value = await window.api.getDmxSettings();
    selected.value ||= settings.value.port ?? "";
  });
const connect = (): Promise<void> =>
  run(() => window.api.connectDmx(selected.value));

onMounted(refresh);
</script>

<template>
  <header class="app-header">
    <div class="row">
      <RouterLink to="/" class="btn btn-icon" aria-label="Retour à l'accueil">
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
          <path d="M10 3L5 8l5 5" />
        </svg>
      </RouterLink>
      <h1 class="h1">Paramètres</h1>
    </div>
    <span class="badge" role="status">
      <span
        class="dot"
        :class="connected ? 'dot-success' : 'dot-danger'"
      ></span>
      {{ connected ? "Interface DMX" : "Interface DMX déconnectée" }}
    </span>
  </header>

  <main class="page">
    <form class="card stack settings" @submit.prevent="connect">
      <label class="field">
        Interface DMX
        <select v-model="selected" class="input" :disabled="busy" required>
          <option value="" disabled>Choisir une interface</option>
          <option v-if="isUnplugged" :value="selected">
            {{ selected }} (non détectée)
          </option>
          <option v-for="p in settings.ports" :key="p.path" :value="p.path">
            {{ p.label }}
          </option>
        </select>
        <span class="field-hint"
          >Port série de l'adaptateur USB-DMX. Le choix est gardé au prochain
          démarrage.</span
        >
      </label>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="row actions-end">
        <button
          type="button"
          class="btn btn-ghost"
          :disabled="busy"
          @click="refresh"
        >
          Actualiser la liste
        </button>
        <button
          type="submit"
          class="btn btn-primary"
          :disabled="busy || !selected"
        >
          Connecter
        </button>
      </div>
    </form>
  </main>
</template>

<style scoped>
.settings {
  width: 100%;
  max-width: 560px;
}
.error {
  font-size: 13px;
  color: var(--c-danger-text);
}
.actions-end {
  justify-content: flex-end;
}
</style>
