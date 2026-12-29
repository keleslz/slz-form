import { Behavior, type BehaviorContext, type BehaviorState, type IBehavior } from "core-slz-form";
import { nextOrderNumber } from "@/api";
import type { VehicleOrderFields } from "../fields";

/**
 * Numérotation automatique, en création : attribué au montage, verrouillé
 * pendant l'appel, repli silencieux sur la saisie si l'appel échoue (B23, B52).
 * Le mode et le toggle sont lus quand le montage rejoue, et le mode est relu
 * après l'appel : une ouverture en édition pendant l'attente ne pose rien. En
 * édition le numéro existe, rien n'est demandé, et `reset(valeur)` ne
 * l'écrase pas.
 *
 * C'est l'écriture de **bas niveau** : une classe sur les hooks du moteur,
 * sans les helpers de `behaviorsFor`, celle à laquelle on descend quand ils ne
 * disent pas le cas — ici décider **avant** d'allumer `loading` + `locked`, et
 * relire le mode après l'appel. `Behavior<VehicleOrderFields, string>` la lie
 * à la map comme les helpers : `watch` n'accepte que des noms de la map, et
 * `this.watched(ctx, …)` rend le champ typé. Sans hook de dépendance, un
 * changement de mode ne la relance pas, seul le montage compte.
 */
class AssignOrderNumberBehavior extends Behavior<VehicleOrderFields, string> {
    override readonly watch = ["mode", "autoNumbering"] as const;

    override async onMount(ctx: BehaviorContext<string>): Promise<BehaviorState> {
        const create = (): boolean => this.watched(ctx, "mode")?.value === "create";
        if (!create() || this.watched(ctx, "autoNumbering")?.value !== true || ctx.getValue() !== undefined) {
            return ctx.state.idle().unlock();
        }
        ctx.push(ctx.state.loading().lock());
        try {
            const number = await nextOrderNumber();
            // Seul le mode est relu : décocher la numérotation pendant l'appel ne
            // retire pas le numéro demandé, comme dans l'onglet React.
            if (!ctx.signal.aborted && create() && ctx.getValue() === undefined) {
                ctx.setValue(number);
            }
        } catch {
            // Le champ reste libre : un numéro non attribué n'est pas une erreur de validation.
        }
        return ctx.state.idle().unlock();
    }
}

export const assignOrderNumber: IBehavior<string> = new AssignOrderNumberBehavior();
