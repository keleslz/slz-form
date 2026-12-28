/**
 * Les flags cumulés du moteur. Ils vont et viennent indépendamment :
 *
 * - `locked` grise le champ et le sort de la saisie ;
 * - `readonly` le laisse lisible et sélectionnable, non modifiable ;
 * - `invisible` ne le rend pas ;
 * - `required` le déclare obligatoire ;
 * - `touched` / `focused` disent l'interaction ;
 * - `mounted` dit qu'il fait partie du formulaire qu'on remplit ;
 * - `submitting` dit que le formulaire est en train de partir ;
 * - `failed` dit que quelque chose a cassé autour du champ — une `failure`
 *   est consignée, hors verdict (invariant 40).
 */
export type MarkerFlag =
    | "locked"
    | "readonly"
    | "invisible"
    | "required"
    | "touched"
    | "focused"
    | "mounted"
    | "submitting"
    | "failed";
