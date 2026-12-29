import { FormController } from "core-slz-form";
import type { VehicleOrderFields } from "./fields";

/**
 * **Le** formulaire de la commande, instancié avec le module. Personne ne
 * l'importe pour s'y abonner : les vues l'adressent par son nom à travers le
 * registre (`@/form/register`), et chaque champ se déclare dans le composant
 * qui le rend. Création et édition sont ce même formulaire, ouvert dans un
 * mode différent.
 */
export const vehicleOrderForm = new FormController<VehicleOrderFields>({ name: "vehicle-order" });
