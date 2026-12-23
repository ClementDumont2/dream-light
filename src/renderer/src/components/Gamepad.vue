<script setup lang="ts">
import { ControllerInputs } from "../../../shared/messages";
import { computed } from "vue";

// Live view of an Xbox pad (standard Gamepad mapping). `pad` null = no pad: everything at rest.
const props = defineProps<{ pad: ControllerInputs | null }>();

const axis = (i: number): number => props.pad?.axes[i] ?? 0;
const btn = (i: number): number => props.pad?.buttons[i] ?? 0;
const on = (i: number): boolean => btn(i) > 0.5;
const dot = (x: number, y: number): Record<string, string> => ({
  transform: `translate(${Math.round(x * 28)}px, ${Math.round(y * 28)}px)`,
});
const fmt = (v: number): string =>
  (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(2).replace(".", ",");

const FACE = [
  [3, "Y", "y"],
  [2, "X", "x"],
  [1, "B", "b"],
  [0, "A", "a"],
] as const;
const DPAD = [
  [12, "up"],
  [14, "left"],
  [15, "right"],
  [13, "down"],
] as const;

const lt = computed(() => `${Math.round(btn(6) * 100)}%`);
const rt = computed(() => Math.round(btn(7) * 100));
</script>

<template>
  <div class="pad" role="img" aria-label="État de la manette en direct">
    <div class="triggers">
      <div class="trigger">
        <span class="t-label">LT</span>
        <span class="bar"
          ><span class="fill fill-lt" :style="{ width: lt }"></span
        ></span>
        <span class="shoulder" :class="{ on: on(4) }">LB</span>
      </div>
      <div class="trigger">
        <span class="shoulder" :class="{ on: on(5) }">RB</span>
        <span class="bar"
          ><span class="fill fill-rt" :style="{ width: `${rt}%` }"></span
        ></span>
        <span class="t-label right">RT</span>
      </div>
    </div>

    <div class="body">
      <div class="stick-wrap">
        <div class="stick">
          <span class="cross-v"></span><span class="cross-h"></span>
          <span class="knob" :style="dot(axis(0), axis(1))"></span>
        </div>
        <span class="caption">Stick G · pan/tilt</span>
      </div>

      <div class="dpad">
        <span
          v-for="[i, area] in DPAD"
          :key="i"
          class="d"
          :class="{ on: on(i) }"
          :style="{ gridArea: area }"
        ></span>
      </div>

      <div class="face">
        <span
          v-for="[i, label, cls] in FACE"
          :key="i"
          class="fbtn"
          :class="[cls, { on: on(i) }]"
          >{{ label }}</span
        >
      </div>

      <div class="stick-wrap">
        <div class="stick">
          <span class="cross-v"></span><span class="cross-h"></span>
          <span class="knob knob-fine" :style="dot(axis(2), axis(3))"></span>
        </div>
        <span class="caption">Stick D · réglage fin</span>
      </div>
    </div>

    <div class="foot mono">
      <span>X {{ fmt(axis(0)) }} · Y {{ fmt(-axis(1)) }}</span>
      <span>RT → dimmer {{ rt }} %</span>
      <span>A → valider</span>
    </div>
  </div>
</template>

<style scoped>
/* Muted Xbox button colours: the pad stays secondary to the light. */
.pad {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: 100%;
  max-width: 400px;
  padding: 16px;
  border-radius: var(--r-lg);
  background: var(--c-bg);
  border: 1px solid var(--c-border);
}

.triggers {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 32px;
}

.trigger {
  display: flex;
  align-items: center;
  gap: 8px;
}

.t-label {
  font-family: var(--font-mono);
  font-size: 14px;
  color: var(--c-text-muted);
  width: 20px;
}

.t-label.right {
  text-align: right;
}

.bar {
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: var(--c-surface-2);
  overflow: hidden;
  display: flex;
}

.fill {
  height: 100%;
}

.fill-lt {
  background: var(--c-text-2);
}

.fill-rt {
  background: var(--c-accent);
  margin-left: auto;
}

.shoulder {
  font-family: var(--font-mono);
  font-size: 14px;
  padding: 2px 4px;
  border-radius: var(--r-xs);
  background: var(--c-surface-2);
  color: var(--c-text-muted);
}

.shoulder.on {
  background: var(--c-text);
  color: var(--c-bg);
}

.body {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.stick-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.stick {
  position: relative;
  width: 88px;
  height: 88px;
  border-radius: 50%;
  background: var(--c-bg-deep);
  border: 1px solid rgba(238, 236, 232, 0.1);
}

.cross-v,
.cross-h {
  position: absolute;
  background: rgba(238, 236, 232, 0.06);
}

.cross-v {
  left: 50%;
  top: 8px;
  bottom: 8px;
  width: 1px;
}

.cross-h {
  top: 50%;
  left: 8px;
  right: 8px;
  height: 1px;
}

.knob {
  position: absolute;
  left: calc(50% - 10px);
  top: calc(50% - 10px);
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--c-text);
  border: 4px solid var(--c-surface-4);
}

.caption {
  font-size: 14px;
  color: var(--c-text-muted);
  white-space: nowrap;
}

.dpad {
  display: grid;
  grid-template-columns: repeat(3, 20px);
  grid-template-rows: repeat(3, 20px);
  grid-template-areas: ". up ." "left . right" ". down .";
  gap: 2px;
}

.d {
  border-radius: var(--r-xs);
  background: var(--c-surface-2);
}

.d.on {
  background: var(--c-text);
}

.face {
  display: grid;
  grid-template-columns: repeat(3, 24px);
  grid-template-rows: repeat(3, 24px);
  grid-template-areas: ". y ." "x . b" ". a .";
  gap: 4px;
}

.fbtn {
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  font-size: 14px;
  font-weight: 600;
  background: var(--c-surface);
  border: 1px solid rgba(238, 236, 232, 0.1);
  color: var(--btn);
}

.fbtn.on {
  background: var(--btn);
  border-color: transparent;
  color: var(--c-bg);
}

.y {
  grid-area: y;
  --btn: #e8b931;
}

.x {
  grid-area: x;
  --btn: #5b8def;
}

.b {
  grid-area: b;
  --btn: #e5484d;
}

.a {
  grid-area: a;
  --btn: #4cc38a;
}

.foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 14px;
  color: var(--c-text-muted);
  border-top: 1px solid var(--c-border);
  padding-top: 8px;
}
</style>
