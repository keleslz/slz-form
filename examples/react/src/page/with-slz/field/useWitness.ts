import { useCallback, useSyncExternalStore } from "react";
import type { FieldNameOf } from "core-slz-form";
import type { FormName, Forms } from "@/form/Forms";
import { formOf } from "@/form/register";

/**
 * Lit la visibilité d'un champ **sans le déclarer**. `useFieldOf` déclare le
 * champ au premier appel, et une section rend avant ses enfants : si elle
 * passait par là, le champ naîtrait ici, sans règles ni réactions, et la
 * déclaration de l'enfant arriverait trop tard. La souscription se pose après
 * le rendu, quand l'enfant a déclaré le champ.
 */
export function useWitness<F extends FormName>(form: F, name: FieldNameOf<Forms[F]>): { hidden: boolean } {
    const subscribe = useCallback((listener: () => void) => {
        const witness = formOf(form).get(name);
        if (witness === null) {
            // La souscription se pose après le rendu : si le champ manque encore, aucun enfant ne le déclare.
            throw new Error(`[demo] le témoin « ${name} » n'est déclaré par aucun champ de la section`);
        }
        return witness.listen(listener);
    }, [form, name]);
    const hidden = useSyncExternalStore(
        subscribe,
        () => formOf(form).get(name)?.snapshot.hasFlag("invisible") ?? false,
    );
    return { hidden };
}
