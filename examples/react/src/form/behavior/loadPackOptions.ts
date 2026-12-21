import { listOptionPacks } from "@/api";
import { loadOptions } from "../orderBehaviors";

/** Les packs d'options, avec le pack entier en meta : GPS et toit ouvrant en dérivent (B34). */
export const loadPackOptions = loadOptions({
    field: "optionPack",
    fetch: async () => {
        const packs = await listOptionPacks();
        return packs.map((pack) => ({ value: pack.id, label: pack.label, meta: pack }));
    },
});
