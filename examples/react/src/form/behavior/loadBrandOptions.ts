import { listBrands } from "@/api";
import { loadOptions } from "../orderBehaviors";

/** Les marques, chargées au montage (B26). */
export const loadBrandOptions = loadOptions({ field: "brand", fetch: () => listBrands() });
