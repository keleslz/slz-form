import { readOnly } from "../orderBehaviors";

/** Un champ dérivé : lisible, jamais saisi (B15). */
export const makeReadOnly = readOnly();
