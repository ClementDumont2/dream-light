<script setup lang="ts">
import type Light from "../../../../../shared/types/lights";
import lightImg from "@renderer/assets/light.png";

defineProps<{ light: Light; active: boolean; runName?: string }>();
</script>

<template>
  <div class="light-row" :class="{ 'is-active': active }">
    <button type="button" class="pick" :aria-current="active">
      <span class="thumb"><img :src="lightImg" alt="" /></span>
      <span class="info">
        <span class="name">{{ light.name }}</span>
        <span class="mono muted range"
          >DMX {{ light.dmxStart }} → {{ light.dmxEnd }}</span
        >
        <span v-if="runName" class="run"
          ><span class="dot dot-success"></span
          ><span class="run-name">{{ runName }}</span></span
        >
      </span>
    </button>
    <!-- Squelette : suppression pas encore branchée -->
    <button
      type="button"
      class="row-action row-action-danger"
      :aria-label="`Supprimer ${light.name}`"
      title="Supprimer la lyre"
      @click.stop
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
</template>

<style scoped>
.light-row {
  display: flex;
  align-items: center;
  border-radius: var(--r-md);
  border: 1px solid transparent;
}
.light-row.is-active {
  background: var(--c-surface-2);
  border-color: rgba(238, 236, 232, 0.1);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
}
.light-row .row-action {
  margin-right: 4px;
}
.pick {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 50px;
  padding: 6px 0 6px 8px;
  border: 0;
  border-radius: var(--r-md);
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition: box-shadow 160ms var(--ease);
}
.pick:hover {
  box-shadow: inset 0 0 0 100px rgba(238, 236, 232, 0.05);
}
.thumb {
  width: 36px;
  height: 36px;
  flex: none;
  border-radius: var(--r-sm);
  background: var(--c-surface);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.thumb img {
  width: 32px;
  height: 32px;
  object-fit: contain;
}
.info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.name {
  font-size: 18px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.range {
  font-size: 15px;
}
.run {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 15px;
  color: var(--c-success-soft);
}
.run-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
