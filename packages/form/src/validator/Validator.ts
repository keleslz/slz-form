import type { FieldsShape, MetaOf, ValueOf } from "../field/Field";
import type { FieldView } from "../field/FieldView";
import type { WatchReader } from "../util/WatchReader";
import { IValidator } from "./IValidator";

/**
 * Un validator **lié à la map des champs**, pour les règles qui lisent
 * d'autres champs. `IValidator<T>` reste le contrat et la classe de base de
 * toute règle ; celle-ci ajoute ce que la map permet : `watch` n'accepte que
 * des noms de la map, et `this.watched(ctx, name)` rend la vue d'un champ
 * **typée** — le pendant de `Behavior<TFields, T, M>` côté validation.
 *
 * ```ts
 * class EndAfterStart extends Validator<BookingFields, string> {
 *     override readonly watch = ["start"] as const;
 *
 *     protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
 *         const start = this.watched(ctx, "start")?.value;      // typé string | undefined
 *         report.errorIf(start !== undefined && value < start, "fin avant début", { code: "order" });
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
 * La map est celle du validator, pas celle du formulaire qui le reçoit : rien
 * ne vérifie, au moment de le poser, que les deux coïncident — même limite que
 * `Behavior` et que les helpers de `behaviorsFor`.
 */
export abstract class Validator<TFields extends FieldsShape, T = string> extends IValidator<T> {
    override readonly watch: readonly Extract<keyof TFields, string>[] = [];

    /**
     * La vue **typée** d'un champ de la map, depuis le `ValidationContext`.
     * Même garde que `ctx.watched` : le nom doit figurer dans `watch`, et
     * `null` si le champ n'existe pas.
     */
    protected watched<K extends Extract<keyof TFields, string>>(
        ctx: WatchReader,
        name: K,
    ): FieldView<ValueOf<TFields[K]>, MetaOf<TFields[K]>> | null {
        // Pont générique, documenté : `K` est contraint à la map, la vue rendue
        // par le contexte ne l'est pas — même raison que `Behavior.watched`.
        return ctx.watched(name) as FieldView<ValueOf<TFields[K]>, MetaOf<TFields[K]>> | null;
    }
}
