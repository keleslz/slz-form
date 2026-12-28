import type { MarkerFlag } from "./MarkerFlag";

/** Les flags cumulés du moteur, à plat. */
export const MARKER_FLAGS: readonly MarkerFlag[] = [
    "locked",
    "readonly",
    "invisible",
    "required",
    "touched",
    "focused",
    "mounted",
    "submitting",
    "failed",
];
