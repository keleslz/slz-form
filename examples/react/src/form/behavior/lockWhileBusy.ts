import type { BehaviorContext, IBehavior } from "core-slz-form";

/**
 * Verrouille le champ tant qu'un autre champ **travaille** (B22) : les champs
 * du client sont figés pendant la vérification du n° de commande, qui peut les
 * préremplir.
 *
 * Observe l'axe d'activité et non la valeur : c'est le `on: ["activity"]` du
 * moteur. Écrit à la main parce que le `lockWhile` typé n'accepte que des noms.
 */
export function lockWhileBusy(source: string): IBehavior<never, never> {
    const compute = (ctx: BehaviorContext<never, never>) =>
        ctx.watched(source)?.hasFlag("loading") ? ctx.state.lock() : ctx.state.unlock();

    return {
        watch: [{ field: source, on: ["activity"] }],
        onMount: compute,
        onDependencyChanged: compute,
    };
}
