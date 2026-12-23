<script setup lang="ts">
import {
  BLOCKS,
  CATS,
  displayValue,
  newAction,
  type BlockType,
  type Cat,
} from "./blocks";
import "./blocks.css";

const emit = defineEmits<{ add: [type: BlockType] }>();

const groups = (Object.keys(CATS) as Cat[]).map((cat) => ({
  cat,
  name: CATS[cat],
  blocks: (Object.keys(BLOCKS) as BlockType[])
    .filter((t) => BLOCKS[t].cat === cat)
    .map((type) => ({
      type,
      ...BLOCKS[type],
      val: type === "par" ? "" : displayValue(newAction(type)),
    })),
}));

function onDragStart(e: DragEvent, type: BlockType): void {
  e.dataTransfer?.setData("text/plain", type);
  if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
}
</script>

<template>
  <aside class="palette" aria-label="Blocs disponibles">
    <p class="hint">
      Glissez un bloc dans le script, ou cliquez pour l'ajouter à la fin
    </p>
    <section
      v-for="g in groups"
      :key="g.cat"
      class="group"
      :class="`cat-${g.cat}`"
    >
      <h2 class="group-title"><span class="dot"></span>{{ g.name }}</h2>
      <button
        v-for="b in g.blocks"
        :key="b.type"
        type="button"
        class="block item"
        draggable="true"
        @dragstart="onDragStart($event, b.type)"
        @click="emit('add', b.type)"
      >
        <span>{{ b.label }}</span>
        <span v-if="b.kind === 'num'" class="block-val mono">{{ b.val }}</span>
        <span v-else-if="b.kind === 'color'" class="swatch"></span>
        <span v-else-if="b.kind === 'pos'" class="block-val">
          position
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
        </span>
        <span v-if="b.unit">{{ b.unit }}</span>
      </button>
    </section>
  </aside>
</template>

<style scoped>
.palette {
  flex: 1 1 272px;
  max-width: 288px;
  padding: 20px 16px;
  border-right: 1px solid var(--c-border);
  background: var(--c-bg-deep);
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.hint {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--c-text-2);
}

.group {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.group-title {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--c-text-2);
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
  background: var(--cat-bg);
}

.item {
  width: 100%;
  text-align: left;
  cursor: grab;
  transition:
    filter 160ms var(--ease),
    transform 120ms var(--ease);
}

.item:hover {
  filter: brightness(1.06);
}

.item:active {
  transform: scale(0.98);
}

.swatch {
  width: 24px;
  height: 24px;
  border-radius: var(--r-xs);
  background: #ff453a;
  box-shadow: inset 0 0 0 2px #f7f5f1;
}
</style>
