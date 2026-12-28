import { ACTIVITY_FLAGS } from "./ACTIVITY_FLAGS";
import { BEHAVIOR_FLAGS } from "./BEHAVIOR_FLAGS";
import { MARKER_FLAGS } from "./MARKER_FLAGS";
import type { UiFlag } from "./UiFlag";
import { VALIDITY_FLAGS } from "./VALIDITY_FLAGS";

/**
 * Les mots que le moteur se réserve.
 *
 * Sans cette garde, `mark("error")` publierait `pristine` **et** `error` — l'état
 * impossible que le découpage en groupes exclusifs existe pour écarter — et
 * `mark("loading")` allumerait une activité que rien ne pourrait éteindre, puisque
 * l'union des flags cumulés ne se soustrait pas.
 *
 * Dérivée, jamais recopiée : un `MarkerFlag` ajouté demain est réservé d'office,
 * sauf s'il rejoint explicitement `BEHAVIOR_FLAGS`.
 */
export const RESERVED_FLAGS: readonly UiFlag[] = [
    ...VALIDITY_FLAGS,
    ...ACTIVITY_FLAGS,
    ...MARKER_FLAGS.filter((flag) => !BEHAVIOR_FLAGS.some((allowed) => allowed === flag)),
];
