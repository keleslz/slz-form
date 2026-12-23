/** Le hook qui tournait quand ça a cassé — `validate` pour une règle. */
export type FailureHook =
    | "onMount"
    | "onChange"
    | "onFocus"
    | "onBlur"
    | "onSubmit"
    | "onDependencyChanged"
    | "onUnmount"
    | "validate";

/**
 * Ce qui a **cassé autour d'un champ** : un fetch qui rejette dans un behavior,
 * une règle qui lève, un hook qui plante. Ni un constat — un validator seul en
 * émet (invariant 13) — ni une faute de conception — celles-là vont dans
 * `form.engineErrors`. Une failure vit dans le snapshot du champ, allume le
 * flag `failed`, et ne pèse jamais sur le verdict (invariant 40, arbitrage 44).
 */
export interface FieldFailure {
    /** D'où elle vient : un hook de behavior, ou une règle de validation. */
    readonly scope: "behavior" | "validator";
    /** Le hook qui tournait — `onMount`, `onDependencyChanged`… — ou `validate` pour une règle. */
    readonly hook: FailureHook;
    /**
     * Qui a échoué : le helper (`loadOptions`, `lookup`, `prefill`), le nom de
     * la règle, ou celui de la classe du behavior — `behavior` pour un littéral.
     */
    readonly source: string;
    /** Ce qui a été levé, tel quel. */
    readonly error: unknown;
    /** `Date.now()` au moment où elle a été consignée. */
    readonly at: number;
}
