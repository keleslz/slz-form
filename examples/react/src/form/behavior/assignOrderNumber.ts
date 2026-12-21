import type { BehaviorContext, IBehavior } from "slz-form";
import { nextOrderNumber } from "@/api";
import { watched } from "../orderBehaviors";

/**
 * Numérotation automatique, en création : attribué au montage, verrouillé
 * pendant l'appel, repli silencieux sur la saisie si l'appel échoue (B23, B52).
 * Le mode et le toggle sont lus quand le montage rejoue, et le mode est relu
 * après l'appel : une ouverture en édition pendant l'attente ne pose rien. En
 * édition le numéro existe, rien n'est demandé, et `reset(valeur)` ne
 * l'écrase pas.
 *
 * Behavior ouvert, pas un helper : il décide **avant** d'allumer `loading` +
 * `locked`, ce qu'un `lookup` ne sait pas faire. Ce qu'il lit est déclaré dans
 * `watch` et lu par `watched(ctx, …)`, typé et visible dans le graphe ; sans
 * hook de dépendance, un changement de mode ne le relance pas, seul le montage
 * compte.
 */
class AssignerOrderNumber implements IBehavior<string> {
    watch = ["mode", "autoNumbering"];
    onMount = async (ctx: BehaviorContext<string>) => {
        const wanted = (): boolean =>
            watched(ctx, "mode")?.value === "create" && watched(ctx, "autoNumbering")?.value === true;
        if (!wanted() || ctx.getValue() !== undefined) {
            return ctx.state.idle().unlock();
        }
        ctx.push(ctx.state.loading().lock());
        try {
            const number = await nextOrderNumber();
            if (!ctx.signal.aborted && wanted() && ctx.getValue() === undefined) {
                ctx.setValue(number);
            }
        } catch {
            // Le champ reste libre : un numéro non attribué n'est pas une erreur de validation.
        }
        return ctx.state.idle().unlock();
    };
}


export const assignOrderNumber: IBehavior<string> = new AssignerOrderNumber()