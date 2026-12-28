import type { BehaviorContext, IBehavior } from "../behavior";
import type { FieldOption, OptionValue } from "../field";
import type { BehaviorState } from "../state";
import { createDebouncer, type Debouncer } from "./debounce";
import { lockedWhilePending } from "./lockedWhilePending";
import type { PendingState } from "./PendingState";

/** Ce qui relance le chargement de la liste. */
export type LoadOptionsTrigger = "mount" | "change" | "dependency";

export interface LoadOptionsParams<T = string, M = never> {
    /** Champs dont le changement relance la liste (select dépendant). */
    watch?: readonly string[];
    /**
     * Déclencheurs. Par défaut `["mount"]`, plus `"dependency"` si `watch` est
     * renseigné. `["change"]` donne un champ de recherche : la frappe de
     * l'utilisateur recharge les suggestions.
     */
    on?: readonly LoadOptionsTrigger[];
    /** Attente avant l'appel, en ms. Indispensable pour un champ de recherche. */
    debounce?: number;
    /**
     * État porté pendant le chargement. Défaut : `loading` + `locked`.
     * Pour une recherche, `openWhilePending` laisse l'utilisateur continuer à taper.
     */
    pending?: PendingState;
    /** Vider la valeur courante quand un champ observé change. Défaut `true`. */
    resetOnReload?: boolean;
    /**
     * Appelé quand le chargement échoue.
     *
     * Sans ça, un réseau tombé est indiscernable d'une liste légitimement vide.
     * Le moteur ne décide pas quoi en faire : à l'appelant de signaler, de
     * réessayer, ou de pousser un constat via un `ExternalValidator`.
     */
    onError?: (error: unknown, ctx: BehaviorContext<T, M>) => void;
}

/**
 * « Va chercher mes options » — le besoin asynchrone le plus courant d'un select,
 * sans avoir à écrire un behavior (invariant 17).
 *
 * Couvre tout le cycle : état d'attente pendant l'appel, options publiées en cas
 * de succès, retour à l'état neutre en cas de succès **comme** d'échec.
 *
 * ```ts
 * loadOptions(fetchBrands)                                    // au montage
 * loadOptions(fetchModels, { watch: ["brand"] })              // select dépendant
 * loadOptions(search, {                                       // champ de recherche
 *     on: ["change"], debounce: 300, pending: openWhilePending,
 * })
 * ```
 *
 * Contrairement à `lookup`, ce behavior ne touche jamais à la valeur du champ —
 * sauf `resetOnReload`, qui vide un select dont la liste vient de changer sous
 * lui. Il n'entre donc jamais en collision avec la frappe de l'utilisateur.
 */
export function loadOptions<T = string, M = never>(
    fetcher: (ctx: BehaviorContext<T, M>) => Promise<readonly FieldOption<OptionValue<T>, M>[]>,
    params: LoadOptionsParams<T, M> = {},
): IBehavior<T, M> {
    const watch = params.watch ?? [];
    const delay = params.debounce ?? 0;
    const pending = params.pending ?? lockedWhilePending;
    const resetOnReload = params.resetOnReload ?? true;
    const triggers = params.on ?? (watch.length > 0 ? ["mount", "dependency"] : ["mount"]);

    // Jeton de run par champ : sans lui, une réponse lente et périmée écrasait
    // une réponse plus récente — le même problème que le validator règle déjà.
    const runs = new Map<string, number>();
    const debouncers = new Map<string, Debouncer>();
    const keyOf = (ctx: BehaviorContext<T, M>): string => `${ctx.form.name}\u0000${ctx.name}`;
    const debouncerOf = (name: string): Debouncer => {
        const existing = debouncers.get(name);
        if (existing) {
            return existing;
        }
        const created = createDebouncer();
        debouncers.set(name, created);
        return created;
    };

    const load = async (ctx: BehaviorContext<T, M>): Promise<BehaviorState> => {
        // Clé qualifiée par le formulaire porteur : deux lignes d'une liste ont
        // les mêmes noms de champ, et le nom seul les ferait se marcher dessus.
        const key = keyOf(ctx);
        const run = (runs.get(key) ?? 0) + 1;
        runs.set(key, run);

        ctx.push(pending(ctx.state));

        if (delay > 0 && !(await debouncerOf(key).wait(delay))) {
            return ctx.state;
        }
        if (ctx.signal.aborted) {
            return ctx.state;
        }

        const fresh = (): boolean => !ctx.signal.aborted && runs.get(key) === run;

        try {
            const options = await fetcher(ctx);
            if (fresh()) {
                ctx.setOptions(options);
            }
        } catch (error) {
            if (fresh()) {
                // Géré — la liste est vide, le champ repasse au repos — mais pas
                // tu : la failure se voit sur le champ (arbitrage 44).
                ctx.setOptions([]);
                ctx.reportFailure(error, "loadOptions");
                params.onError?.(error, ctx);
            }
        }

        // Une réponse dépassée ne touche pas non plus à l'état d'attente : le
        // run le plus récent est encore en vol, il doit rester `loading`.
        return runs.get(key) === run ? ctx.state.idle().unlock().show() : ctx.state;
    };

    return {
        watch,
        onMount: triggers.includes("mount") ? load : undefined,
        onChange: triggers.includes("change") ? (ctx) => load(ctx) : undefined,
        onDependencyChanged: triggers.includes("dependency")
            ? (ctx) => {
                // La liste change sous le champ : la sélection précédente n'a
                // plus de sens. Ne vaut que pour un rechargement par dépendance.
                // `clear` et non `setValue(undefined)` : le champ repart non
                // touché, sinon un select obligatoire afficherait « requis ».
                if (resetOnReload) {
                    ctx.clear();
                }
                return load(ctx);
            }
            : undefined,
        onSubmit: (ctx) => {
            debouncers.get(keyOf(ctx))?.flush();
        },
        onUnmount: (ctx) => {
            const key = keyOf(ctx);
            debouncers.get(key)?.cancel();
            debouncers.delete(key);
            runs.delete(key);
        },
    };
}
