<script setup lang="ts">
import type Light from "../../../../shared/types/lights";
import LightCard from "./Card/LightCard.vue";
import Animation from "../../../../shared/types/animations";

defineProps<{ lights: Light[]; playing: Map<string, Animation> }>();
const selectedId = defineModel<string | null>({ required: true });
defineEmits<{ new: [] }>();
</script>

<template>
  <section class="stack lights">
    <div class="row section-head">
      <h2 class="eyebrow">
        Lyres <span class="count">{{ lights.length }}</span>
      </h2>
      <button type="button" class="btn btn-link" @click="$emit('new')">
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
        Ajouter
      </button>
    </div>
    <div class="list">
      <LightCard
        v-for="light in lights"
        :key="light.id"
        :light="light"
        :active="light.id === selectedId"
        :run-name="playing.get(light.id)?.name"
        @click="selectedId = light.id"
      />
      <p v-if="!lights.length" class="muted empty">Aucune lyre enregistrée</p>
    </div>
  </section>
</template>

<style scoped>
.lights {
  gap: 8px;
}
.section-head {
  justify-content: space-between;
  padding-left: 8px;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.empty {
  padding: 8px;
  font-size: 16px;
}
</style>
