import {
    behaviorsFor,
    type BehaviorContext,
    type BehaviorState,
    type FieldOption,
    type FieldsShape,
    type IBehavior,
    type MetaOf,
    type OptionValueOf,
    type ValueOf,
} from "core-slz-form";
import { loadOptionsThen } from "./loadOptionsThen";
import { lockWhileBusy } from "./lockWhileBusy";

/**
 * Les behaviors écrits pour l'application, liés à une carte de champs — sur le
 * modèle de `behaviorsFor` : les noms sont contraints à la carte, le meta lu
 * est typé, et rien n'est retenu à l'exécution.
 */
export function extraBehaviorsFor<TFields extends FieldsShape>() {
    type Name = Extract<keyof TFields, string>;
    type Ctx<K extends Name> = BehaviorContext<ValueOf<TFields[K]>, MetaOf<TFields[K]>>;
    type Options<K extends Name> = readonly FieldOption<OptionValueOf<TFields[K]>, MetaOf<TFields[K]>>[];
    const { watched } = behaviorsFor<TFields>();

    return {
        /** Verrouille le champ tant qu'un autre champ travaille (B22). */
        lockWhileBusy: (source: Name): IBehavior<never, never> => lockWhileBusy(source),

        /**
         * Dérive la valeur du champ depuis le **meta de l'option sélectionnée**
         * d'un autre champ : le pack d'options alimente « GPS » et « toit
         * ouvrant » (B34), la version porte sa catégorie (B35). Chaque cible
         * écrit son propre état ; la source n'écrit jamais chez les autres.
         */
        copyMeta<S extends Name, T>(source: S, pick: (meta: MetaOf<TFields[S]>) => T): IBehavior<T> {
            const copy = (ctx: BehaviorContext<T>) => {
                const view = watched(ctx, source);
                const selected = view?.options.find((option) => option.value === view.value);
                ctx.setValue(selected?.meta === undefined ? undefined : pick(selected.meta));
            };
            // La valeur **et** l'activité de la source : quand sa liste finit de
            // charger après qu'une valeur a été posée (enregistrement chargé avant
            // les options), le meta n'est lisible qu'à ce moment-là.
            return {
                watch: [{ field: source, on: ["value", "activity"] }],
                onMount: copy,
                onDependencyChanged: copy,
            };
        },

        /**
         * `loadOptions`, plus une décision **une fois la liste connue** : choisir
         * une valeur par défaut (B32), verrouiller un select à option unique
         * (B27), fixer la devise seulement si le champ est vide (B33).
         */
        loadOptionsThen<K extends Name, W extends Name = never>(params: {
            field: K;
            watch?: readonly W[];
            fetch: (ctx: Ctx<K>) => Promise<Options<K>>;
            then: (ctx: Ctx<K>, options: Options<K>) => BehaviorState;
        }): IBehavior<ValueOf<TFields[K]>, MetaOf<TFields[K]>> {
            return loadOptionsThen<ValueOf<TFields[K]>, MetaOf<TFields[K]>>(params);
        },
    };
}
