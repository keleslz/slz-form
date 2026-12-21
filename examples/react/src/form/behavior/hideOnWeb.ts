import { hideWhen } from "../orderBehaviors";

/** Masqué sur le canal web. */
export const hideOnWeb = hideWhen({ watch: ["channel"], when: ({ channel }) => channel === "web" });
