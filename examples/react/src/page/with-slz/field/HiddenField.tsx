import type { FieldNameOf, ValueOf } from "core-slz-form";
import type { FormName, Forms, HiddenFields } from "@/form/Forms";
import { useFieldOf } from "@/form/register";

/**
 * L'équivalent d'un `<input type="hidden">` : un champ qui part avec le
 * formulaire sans être saisi. La page le pilote par `value`, les réactions des
 * autres champs l'observent comme n'importe quel champ. Rien n'est rendu.
 * Les noms acceptés sont ceux que `HiddenFields` réserve à ce composant.
 */
export function HiddenField<F extends FormName, K extends HiddenFields[F] & FieldNameOf<Forms[F]>>(props: { form: F; name: K; value: ValueOf<Forms[F][K]> }) {
    useFieldOf<F, K>(props.form, { name: props.name, value: props.value });
    return null;
}
