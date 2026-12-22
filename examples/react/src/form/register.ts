import { FormRegister } from "slz-form";
import { vehicleOrderForm } from "./FormController";

/**
 * Le registre des formulaires de l'application, au niveau module : les
 * composants de champ y retrouvent un formulaire par son nom. Pas de provider
 * ni de contexte React, le registre n'en a pas besoin. Les noms enregistrés ici
 * sont ceux de `Forms`.
 */
export const register = new FormRegister({ values: [vehicleOrderForm] });
