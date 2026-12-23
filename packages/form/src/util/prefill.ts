import type { BehaviorContext, IBehavior } from "../behavior";

/**
 * Fills the field from an API on mount, locked and `loading` meanwhile.
 *
 * The write goes through `ctx.setValue`, which does not mark the field touched:
 * a prefilled value is not a user interaction, so the field stays `pristine`.
 */
export function prefill<T = string>(
    fetcher: (ctx: BehaviorContext<T>) => Promise<T | undefined>,
): IBehavior<T> {
    return {
        onMount: async (ctx) => {
            ctx.push(ctx.state.loading().lock());
            try {
                const value = await fetcher(ctx);
                if (!ctx.signal.aborted && value !== undefined) {
                    ctx.setValue(value);
                }
            } catch (error) {
                // Le champ reste vide : un préremplissage qui échoue n'est pas une
                // erreur de validation. Mais il ne se tait pas : la failure se
                // voit sur le champ (arbitrage 44).
                if (!ctx.signal.aborted) {
                    ctx.reportFailure(error, "prefill");
                }
            }
            return ctx.state.idle().unlock();
        },
    };
}
