import type { AnyFieldView } from "../field/FieldView";
import type { FieldsShape, MetaOf, ValueOf } from "../field/Field";
import type { FieldView } from "../field/FieldView";
import type { WatchReader } from "../util/WatchReader";
import type { BehaviorContext } from "./BehaviorContext";
import type { BehaviorResult, IBehavior, WatchTrigger } from "./IBehavior";

/** Une dépendance déclarée, dont le nom est contraint à la map. */
export type WatchTargetOf<TFields extends FieldsShape> =
    | Extract<keyof TFields, string>
    | { readonly field: Extract<keyof TFields, string>; readonly on: readonly WatchTrigger[] };

/**
 * L'écriture de **bas niveau** d'un behavior : une classe sur les hooks du
 * moteur, pour les cas que les helpers de `behaviorsFor` ne disent pas —
 * décider avant d'allumer `loading`, pousser un état, attendre, relire. Elle
 * est liée à la map des champs comme les helpers le sont : `watch` n'accepte
 * que des noms de la map, et `this.watched(ctx, name)` rend la vue d'un champ
 * **typée**.
 *
 * ```ts
 * class AssignNumber extends Behavior<OrderFields, string> {
 *     override readonly watch = ["mode", "autoNumbering"] as const;
 *
 *     override async onMount(ctx: BehaviorContext<string>): Promise<BehaviorState> {
 *         if (this.watched(ctx, "mode")?.value !== "create") {   // typé OrderMode
 *             return ctx.state;
 *         }
 *         …
 *     }
 * }
 * ```
 *
 * `watch` se redéclare comme **champ** de classe, `as const` ou annoté, jamais
 * comme accesseur : le compilateur refuse `get watch()` (TS2611), et en
 * JavaScript nu il serait masqué par celui-ci en silence. Lire un champ que
 * `watch` ne déclare pas reste une garde du moteur à l'exécution (invariants
 * 7, 23), routée vers `form.engineErrors`.
 *
 * La map est celle du behavior, pas celle du formulaire qui le reçoit : rien
 * ne vérifie, au moment de le poser, que les deux coïncident — même limite que
 * les helpers de `behaviorsFor`.
 */
export abstract class Behavior<TFields extends FieldsShape, T = string, M = never> implements IBehavior<T, M> {
    readonly watch: readonly WatchTargetOf<TFields>[] = [];

    onMount?(ctx: BehaviorContext<T, M>): BehaviorResult;
    onChange?(ctx: BehaviorContext<T, M>, value: T | undefined): BehaviorResult;
    onFocus?(ctx: BehaviorContext<T, M>): BehaviorResult;
    onBlur?(ctx: BehaviorContext<T, M>): BehaviorResult;
    onSubmit?(ctx: BehaviorContext<T, M>): BehaviorResult;
    onDependencyChanged?(ctx: BehaviorContext<T, M>, dependency: AnyFieldView): BehaviorResult;
    onUnmount?(ctx: BehaviorContext<T, M>): void;

    /**
     * La vue **typée** d'un champ de la map, depuis un `BehaviorContext` comme
     * depuis un `ValidationContext`. Même garde que `ctx.watched` : le nom
     * doit figurer dans `watch`, et `null` si le champ n'existe pas.
     */
    protected watched<K extends Extract<keyof TFields, string>>(
        ctx: WatchReader,
        name: K,
    ): FieldView<ValueOf<TFields[K]>, MetaOf<TFields[K]>> | null {
        // Pont générique, documenté : `K` est contraint à la map, la vue rendue
        // par le contexte ne l'est pas — même raison que `behaviorsFor().watched`.
        return ctx.watched(name) as FieldView<ValueOf<TFields[K]>, MetaOf<TFields[K]>> | null;
    }
}
