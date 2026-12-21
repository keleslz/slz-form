import type { BehaviorContext, BehaviorState, FieldNameOf, IBehavior } from "slz-form";
import { nextOrderNumber } from "@/api";
import type { VehicleOrderFields } from "../fields";
import { watched } from "../orderBehaviors";

/**
 * Numérotation automatique, en création : attribué au montage, verrouillé
 * pendant l'appel, repli silencieux sur la saisie si l'appel échoue (B23, B52).
 * Le mode et le toggle sont lus quand le montage rejoue, et le mode est relu
 * après l'appel : une ouverture en édition pendant l'attente ne pose rien. En
 * édition le numéro existe, rien n'est demandé, et `reset(valeur)` ne
 * l'écrase pas.
 *
 * C'est l'écriture de **bas niveau** : un behavior sur les hooks du moteur,
 * sans helper, celle à laquelle on descend quand les helpers ne disent pas le
 * cas — ici décider **avant** d'allumer `loading` + `locked`, et relire le
 * mode après l'appel. Elle garde les règles des helpers : ce qu'elle lit est
 * déclaré dans `watch` et lu par `watched(ctx, …)`, typé et visible dans le
 * graphe. Sans hook de dépendance, un changement de mode ne la relance pas,
 * seul le montage compte.
 */
class AssignOrderNumberBehavior implements IBehavior<string> {
    readonly watch: readonly FieldNameOf<VehicleOrderFields>[] = ["mode", "autoNumbering"];

    async onMount(ctx: BehaviorContext<string>): Promise<BehaviorState> {
        const create = (): boolean => watched(ctx, "mode")?.value === "create";
        if (!create() || watched(ctx, "autoNumbering")?.value !== true || ctx.getValue() !== undefined) {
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
