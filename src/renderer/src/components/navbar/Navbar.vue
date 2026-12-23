<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

defineProps<{ dmxConnected: boolean; running: number }>();

const isControllerConnected = ref(false);
const refreshController = (): void => {
  isControllerConnected.value = navigator
    .getGamepads()
    .some((g) => g?.connected);
};

onMounted(() => {
  refreshController();
  window.addEventListener("gamepadconnected", refreshController);
  window.addEventListener("gamepaddisconnected", refreshController);
});
onUnmounted(() => {
  window.removeEventListener("gamepadconnected", refreshController);
  window.removeEventListener("gamepaddisconnected", refreshController);
});
</script>

<template>
  <header class="app-header navbar">
    <div class="row brand">
      <slot />
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
        <circle
          cx="10"
          cy="10"
          r="8.25"
          fill="none"
          stroke="var(--c-text)"
          stroke-width="1.5"
        />
        <circle cx="10" cy="10" r="3.5" fill="var(--c-accent)" />
      </svg>
      <span class="title">DreamLight</span>
      <span class="mono universe">Univers 1</span>
    </div>
    <div class="row wrap status">
      <RouterLink
        to="/animations/running"
        class="btn btn-sm running"
        :aria-label="`Animations en cours : ${running} ${running > 1 ? 'lyres actives' : 'lyre active'}`"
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
          <path d="M2.5 4h8M2.5 8h5M2.5 12h5" />
          <path d="M10.5 9v5l4-2.5z" />
        </svg>
        En cours<span class="mono count">{{ running }}</span>
      </RouterLink>
      <span class="badge">
        <span
          class="dot"
          :class="dmxConnected ? 'dot-success' : 'dot-danger'"
        ></span>
        {{ dmxConnected ? "Interface DMX" : "Interface DMX déconnectée" }}
      </span>
      <span class="badge">
        <span
          class="dot"
          :class="isControllerConnected ? 'dot-success' : 'dot-danger'"
        ></span>
        {{ isControllerConnected ? "Manette Xbox" : "Manette non connectée" }}
      </span>
      <RouterLink
        to="/settings"
        class="btn btn-icon"
        aria-label="Paramètres"
        title="Paramètres"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-2.9-1.08l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.09 14H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.28-2.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 10 3.18V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 2.82 1.26l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.91 10H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
          />
        </svg>
      </RouterLink>
    </div>
  </header>
</template>

<style scoped>
.navbar {
  min-height: 56px;
}
.brand {
  gap: 12px;
}
.title {
  font-size: 19px;
  font-weight: 600;
}
.universe {
  font-size: 15px;
  color: var(--c-text-muted);
}
.status {
  gap: 20px;
}
.running {
  padding: 0 8px 0 12px;
  background: var(--c-surface);
}
.count {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: rgba(92, 199, 154, 0.16);
  color: var(--c-success-soft);
  font-size: 15px;
  text-align: center;
  line-height: 20px;
}
</style>
