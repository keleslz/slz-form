import type { AvailabilityFlag } from "./AvailabilityFlag";

/**
 * Ce qu'un Behavior a le droit d'émettre : la disponibilité, et **les flags de
 * l'application**.
 *
 * Le reste appartient à un autre émetteur — la validité au Validator, l'activité
 * au couple `loading()`/`idle()`, l'interaction et la présence au Controller.
 */
export type BehaviorFlag = AvailabilityFlag | (string & {});
