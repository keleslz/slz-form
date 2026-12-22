import type { FieldNameOf } from "slz-form";
import { type VehicleOrderFields } from "../fields";
import { vehicleOrderForm } from "../FormController";

type Name = FieldNameOf<VehicleOrderFields>;

/** Le contexte, lu au moment où une réaction rejoue : mode, numérotation, id de la commande. */
export const context = <K extends Name>(name: K) => vehicleOrderForm.get(name)?.snapshot.value;
