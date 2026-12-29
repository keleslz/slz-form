import type {
    FieldNameOf,
    FieldsShape,
    FormController,
    FormRegister,
    MetaOf,
    ValueOf,
} from "core-slz-form";
import { useFieldOn, type UseFieldParams, type UseFieldResult } from "./useField";

/**
 * Les formulaires d'une application, par nom : chaque clé est le `name` d'un
 * formulaire enregistré, sa valeur la map de champs de ce formulaire.
 *
 * ```ts
 * type Forms = { address: AddressFields; order: OrderFields };
 * ```
 *
 * Un `type`, pas une `interface` : seul un alias de type porte la signature
 * d'index implicite que cette contrainte exige, comme `FieldsShape` pour une
 * map de champs.
 */
export type FormsShape = Record<string, FieldsShape>;

/**
 * Les helpers d'un registre, liés à la map des formulaires de l'application.
 *
 * ```ts
 * export const register = new FormRegister({ values: [addressForm, orderForm] });
 * export const { formOf, useFieldOf } = hooksForRegister<Forms>(register);
 *
 * formOf("address");                            // FormController<AddressFields>
 * useFieldOf("address", { name: "postcode" });  // form et name vérifiés
 * ```
 *
 * C'est le chemin des composants de champ génériques : ils reçoivent le nom du
 * formulaire et le nom du champ en props, sans importer d'instance. Le registre
 * range des `FormController<any>` — il connaît les noms, pas les maps — et
 * `TForms` est ce qui rattache chaque nom à sa map. Les noms de `TForms` doivent
 * être ceux des formulaires enregistrés : un nom absent du registre fait
 * échouer `require(name)` à l'appel, comme avant.
 */
export function hooksForRegister<TForms extends FormsShape>(register: FormRegister) {
    type Name = Extract<keyof TForms, string>;

    /**
     * Le formulaire d'un nom, typé par sa map.
     *
     * Pont générique, documenté dans le skill `slz-form-api` (règle 7) : le
     * registre rend un `FormController<any>`, et `TForms[F]` est la map que ce
     * nom désigne, déclarée une fois par l'application. Le `any` du registre
     * passerait sans cast ; le `as` est volontairement explicite, pour que le
     * pont se voie. C'est le seul `as` qui retype un formulaire entier.
     */
    function formOf<F extends Name>(name: F): FormController<TForms[F]> {
        return register.require(name) as FormController<TForms[F]>;
    }

    /**
     * `useField` d'un formulaire désigné par son nom : le nom du formulaire est
     * contraint à `TForms`, le nom du champ à la map de ce formulaire, la valeur
     * et le meta en découlent.
     *
     * `V` et `M` peuvent être fixés par l'appelant : un composant de champ texte
     * pose `V` à `string` après avoir garanti, au niveau de ses props, que le
     * champ nommé est bien de ce type.
     */
    function useFieldOf<
        F extends Name,
        K extends FieldNameOf<TForms[F]>,
        V = ValueOf<TForms[F][K]>,
        M = MetaOf<TForms[F][K]>,
    >(
        form: F,
        params: { name: K } & Omit<UseFieldParams<V, M>, "name">,
    ): UseFieldResult<V, M> {
        return useFieldOn<V, M>(formOf(form), params);
    }

    return { formOf, useFieldOf };
}
