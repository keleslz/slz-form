import { listRegions } from "@/api";
import { loadOptions } from "../orderBehaviors";

/** Les régions du pays de livraison, rechargées quand il change. */
export const loadRegionOptions = loadOptions({
    field: "deliveryRegion",
    watch: ["deliveryCountry"],
    fetch: ({ deliveryCountry }) => listRegions(deliveryCountry ?? ""),
});
