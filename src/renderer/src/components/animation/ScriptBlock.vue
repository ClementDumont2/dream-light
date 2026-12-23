<script setup lang="ts">
import type { Position } from "../../../../shared/types/positions";
import { BLOCKS, displayValue, withValue } from "./blocks";
import "./blocks.css";
import { computed } from "vue";
import { Action } from "../../../../shared/types/animations";

// One action of the script, with its value editable in place.
const props = defineProps<{ action: Action; positions: Position[] }>();
const emit = defineEmits<{ update: [action: Action]; remove: [] }>();

const def = computed(() => BLOCKS[props.action.type]);
const onValue = (e: Event): void =>
  emit("update", withValue(props.action, (e.target as HTMLInputElement).value));
</script>

<template>
  <div class="block" :class="`cat-${def.cat}`">
    <span>{{ def.label }}</span>
    <input
      v-if="def.kind === 'num'"
      type="number"
      step="any"
      :min="def.min"
      :max="def.max"
      class="block-val mono num"
      :aria-label="def.label"
      :value="displayValue(action)"
      @change="onValue"
    />
    <input
      v-else-if="def.kind === 'color'"
      type="color"
      class="block-val color"
      aria-label="Couleur"
      :value="displayValue(action)"
      @change="onValue"
    />
    <select
      v-else-if="def.kind === 'pos'"
      class="block-val"
      aria-label="Position"
      :value="displayValue(action)"
      @change="onValue"
    >
      <option v-if="!positions.length" value="" disabled>
        Aucune position
      </option>
      <option v-for="p in positions" :key="p.id" :value="p.id">
        {{ p.name }}{{ p.isDefault ? " (Défaut)" : "" }}
      </option>
    </select>
    <span v-if="def.unit">{{ def.unit }}</span>
    <button
      type="button"
      class="remove"
      aria-label="Supprimer le bloc"
      @click="emit('remove')"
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
</template>

<style scoped>
.num {
  width: 64px;
  text-align: center;
}

.color {
  width: 40px;
  padding: 2px;
}

.remove {
  width: 24px;
  height: 24px;
  margin-right: -4px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--r-xs);
  background: rgba(0, 0, 0, 0.12);
  color: inherit;
  cursor: pointer;
}

.remove:hover {
  background: rgba(0, 0, 0, 0.2);
}
</style>
