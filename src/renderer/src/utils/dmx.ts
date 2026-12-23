// ponytail: fixture travel from its spec sheet, for display only; make it per light if another model shows up.
export const PAN_DEGREES = 540;
export const TILT_DEGREES = 270;

/** IPC errors arrive as "Error invoking remote method 'x': Error: ..."; keep the useful part. */
export const ipcErrorMessage = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e)).replace(
    /^Error invoking remote method '[^']+': (Error: )?/,
    "",
  );
