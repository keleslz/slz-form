import type { ActivityFlag } from "./ActivityFlag";
import type { MarkerFlag } from "./MarkerFlag";
import type { ValidityFlag } from "./ValidityFlag";

/**
 * Les flags disent **dans quel état** est un champ. Les données — valeur,
 * options, messages — disent ce qu'il contient, et ne sont pas des flags.
 *
 * Deux natures, et une seule règle par nature :
 *
 * - **exclusif** : une valeur à la fois, poser l'une retire l'autre ;
 * - **cumulé** : un ensemble, l'union fait foi (un seul `lock()` verrouille) et
 *   l'absence vaut défaut — c'est ce qui donne un sens à « cesser d'émettre ».
 *
 * Une union plate produirait `pristine` + `error`, qui n'est pas un état : les
 * groupes exclusifs existent pour ça, et ce sont les seuls à vocabulaire fermé.
 */

/** Le vocabulaire du moteur, à plat : ce que `hasFlag(...)` connaît d'avance. */
export type UiFlag = ValidityFlag | ActivityFlag | MarkerFlag;
