import { listModels } from "@/api";
import { loadOptions } from "../orderBehaviors";

/** Les modèles de la marque choisie, rechargés quand elle change (B27). */
export const loadModelOptions = loadOptions({ field: "model", watch: ["brand"], fetch: ({ brand }) => listModels(brand ?? "") });
