export * from "./hooksFor";
// `useFieldOn` est exporté comme **valeur** : c'est ce qui permet de lier un
// champ au formulaire d'une ligne, `useFieldOn(row.form, { name: "qty" })`.
export { useFieldOn } from "./useField";
export type { UseFieldParams, UseFieldResult } from "./useField";
export * from "./useFieldArray";
export * from "./hooksForRegister";
// La map des formulaires vit dans le cœur, avec le registre qu'elle type ;
// elle reste importable depuis l'adaptateur.
export type { FormsShape } from "core-slz-form";
