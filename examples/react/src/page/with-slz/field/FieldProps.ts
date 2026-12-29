import type { FieldNameOf, IBehavior, IValidator, MetaOf, ValueOf } from "core-slz-form";
import type { FormName, Forms, HiddenFields } from "@/form/Forms";

/** Les champs d'un formulaire, moins ceux qui passent par `HiddenField`. */
export type VisibleFields<F extends FormName> = Exclude<FieldNameOf<Forms[F]>, HiddenFields[F]>;

/**
 * Les champs rendus d'un formulaire dont la valeur est du type demandé :
 * `<NumberField form="vehicle-order" name="plate" />` ne compile pas, ni
 * `<TextField form="vehicle-order" name="mode" />`.
 */
export type FieldsOfType<F extends FormName, V> = {
    [K in VisibleFields<F>]: ValueOf<Forms[F][K]> extends V ? K : never;
}[VisibleFields<F>];

/**
 * Ce qu'un champ déclare, là où il est rendu : le formulaire auquel il
 * appartient, son nom, ses règles, ses réactions, et au besoin sa valeur de
 * départ. `V` est le type de valeur du composant (`string` pour un champ
 * texte) ; `FieldsOfType` garantit que `name` désigne un champ de ce type.
 * Le composant passe tout à `useFieldOf` ; le moteur lit ces paramètres à la
 * **première** déclaration du champ et les ignore ensuite, le champ existant
 * déjà.
 */
export interface FieldProps<F extends FormName, K extends FieldNameOf<Forms[F]>, V> {
    form: F;
    name: K;
    label: string;
    hint?: string;
    required?: boolean;
    /** La valeur du champ tant que rien ne l'a écrite : celle d'un formulaire neuf. */
    initialValue?: V;
    validator?: IValidator<V> | readonly IValidator<V>[];
    /** Réactions, listes comprises : les options d'un select viennent toujours d'une réaction. */
    behaviors?: readonly IBehavior<V, MetaOf<Forms[F][K]>>[];
}
