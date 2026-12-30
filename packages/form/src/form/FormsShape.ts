import type { FieldsShape } from "../field/Field";

/**
 * Les formulaires d'une application, par nom : chaque clé est le `name` d'un
 * formulaire enregistré, sa valeur la map de champs de ce formulaire.
 *
 * ```ts
 * type Forms = { address: AddressFields; order: OrderFields };
 * new FormRegister<Forms>({ values: [addressForm, orderForm] });
 * ```
 *
 * Un `type`, pas une `interface` : seul un alias de type porte la signature
 * d'index implicite que cette contrainte exige, comme `FieldsShape` pour une
 * map de champs.
 */
export type FormsShape = Record<string, FieldsShape>;
