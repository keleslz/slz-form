import { FormRegister } from "core-slz-form";
import { hooksForRegister } from "react-slz-form";
import { vehicleOrderForm } from "./FormController";
import type { Forms } from "./Forms";

/**
 * Le registre des formulaires de l'application, au niveau module : les
 * composants de champ y retrouvent un formulaire par son nom. Pas de provider
 * ni de contexte React, le registre n'en a pas besoin. Les noms enregistrés ici
 * sont ceux de `Forms`.
 */
export const register = new FormRegister({ values: [vehicleOrderForm] });

/**
 * Le formulaire d'un nom, typé par sa map (`formOf`), et `useField` d'un
 * formulaire désigné par son nom (`useFieldOf`) : `form` est contraint aux noms
 * de `Forms`, `name` aux champs de ce formulaire. Liés une fois au registre,
 * comme `hooksFor(form)` lie ses hooks à un formulaire.
 */
export const { formOf, useFieldOf } = hooksForRegister<Forms>(register);
