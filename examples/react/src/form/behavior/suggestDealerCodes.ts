import { searchDealersByCode } from "@/api";
import { suggest } from "../orderBehaviors";

/** Annuaire externe par code, mêmes règles que la recherche par nom (B36–B39). */
export const suggestDealerCodes = suggest({
    field: "dealerCodeSearch",
    debounce: 250,
    fetch: async ({ value }) => {
        if ((value ?? "").length < 2) {
            return [];
        }
        const dealers = await searchDealersByCode(value ?? "");
        return dealers.map((dealer) => ({ value: dealer.id, label: dealer.code, meta: dealer }));
    },
});
