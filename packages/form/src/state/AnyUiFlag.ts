import type { UiFlag } from "./UiFlag";

/**
 * Le vocabulaire ouvert : celui du moteur, **plus les flags de l'application**.
 *
 * Ouvrir n'est sans risque que du côté cumulé, où deux behaviors s'additionnent
 * sans pouvoir se contredire. Les groupes exclusifs, eux, restent fermés.
 *
 * `(string & {})` — et non `string` — pour que les flags connus restent proposés
 * à l'autocomplétion au lieu d'être absorbés par le type large.
 */
export type AnyUiFlag = UiFlag | (string & {});
