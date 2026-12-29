import type { ReactNode } from "react";
import type { FieldNameOf } from "core-slz-form";
import type { FormName, Forms } from "@/form/Forms";
import { useWitness } from "./useWitness";

/**
 * Une section qui se masque sur un **champ témoin** : la vue lit un flag,
 * elle ne refait pas la règle. Ses champs restent **montés** : masqués, ils
 * continuent d'envoyer leur valeur. Le témoin est l'un de ses enfants, qui le
 * déclare ; la section ne fait que le lire.
 */
export function WitnessedSection<F extends FormName>(props: { form: F; title: string; witness: FieldNameOf<Forms[F]>; children: ReactNode }) {
    const witness = useWitness(props.form, props.witness);

    return (
        <section className="section" hidden={witness.hidden}>
            <h2>{props.title}</h2>
            {props.children}
        </section>
    );
}
