import { onMounted, onUnmounted, ref, type Ref } from "vue";
const POLL_MS = 500;
import type Animation from "../../../shared/types/animations";

/** Animations playing right now, keyed by light id. */
export default function usePlayingAnimations(): {
  playing: Ref<Map<string, Animation>>;
  refresh: () => Promise<void>;
} {
  const playing = ref(new Map<string, Animation>());
  const refresh = async (): Promise<void> => {
    playing.value =
      (await window.api.getAllPlayingAnimations().catch(() => null)) ??
      new Map();
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  onMounted(() => {
    refresh();
    timer = setInterval(refresh, POLL_MS);
  });
  onUnmounted(() => clearInterval(timer));
  return { playing, refresh };
}
