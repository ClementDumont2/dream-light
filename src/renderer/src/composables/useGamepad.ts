import { onMounted, onUnmounted, ref, Ref } from "vue";

/**
 * Calls `onFrame` with the first connected gamepad on every animation frame.
 * Polls navigator.getGamepads() instead of waiting for "gamepadconnected", which only fires once per page.
 */
export function useGamepad(onFrame: (gp: Gamepad) => void): Ref<boolean> {
  const connected = ref(false);
  let raf = 0;
  const loop = (): void => {
    const gp = navigator.getGamepads().find((g) => g?.connected) ?? null;
    connected.value = gp !== null;
    if (gp) onFrame(gp);
    raf = requestAnimationFrame(loop);
  };
  onMounted(() => (raf = requestAnimationFrame(loop)));
  onUnmounted(() => cancelAnimationFrame(raf));
  return connected;
}
