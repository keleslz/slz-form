import { hideWhen } from "../orderBehaviors";

/** Masqué en création : le champ n'a de sens que sur une commande qui existe. */
export const hideInCreate = hideWhen({ watch: ["mode"], when: ({ mode }) => mode !== "edit" });
