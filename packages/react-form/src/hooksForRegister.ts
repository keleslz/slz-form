import type { FieldNameOf, FormRegister, FormsShape, MetaOf, ValueOf } from "core-slz-form";
import { useFieldOn, type UseFieldParams, type UseFieldResult } from "./useField";

/**
 * Les helpers d'un registre, liés à la map des formulaires de l'application.
 *
 * ```ts
 * export const register = new FormRegister<Forms>({ values: [addressForm, orderForm] });
 * export const { formOf, useFieldOf } = hooksForRegister(register);
 *
 * formOf("address");                            // FormController<AddressFields>
 * useFieldOf("address", { name: "postcode" });  // form et name vérifiés
 * ```
 *
 * C'est le chemin des composants de champ génériques : ils reçoivent le nom du
 * formulaire et le nom du champ en props, sans importer d'instance. Le registre
 * porte lui-même la map des formulaires : `TForms` est déduit de son type, et
 * `formOf` est celui du registre. L'adaptateur n'ajoute que `useFieldOf`.
 *
 * La forme explicite `hooksForRegister<Forms>(register)` reste acceptée pour un
 * registre déclaré sans map : son `FormController<any>` se range sous `Forms`.
 */
export function hooksForRegister<TForms extends FormsShape>(register: FormRegister<TForms>) {
    type Name = Extract<keyof TForms, string>;

    const { formOf } = register;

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
