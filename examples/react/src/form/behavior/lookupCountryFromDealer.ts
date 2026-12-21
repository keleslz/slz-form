import { getDealer } from "@/api";
import { lookup } from "../orderBehaviors";
import { DEALER_SOURCES } from "./dealerSources";

/**
 * Le pays suit le concessionnaire choisi (B36) ; le reste suit par le graphe.
 * Pas en édition : le verrou n'arrête que l'utilisateur, un `lookup` écrit
 * quand même, donc la règle le dit aussi. Une réaction par source.
 */
export const lookupCountryFromDealer = DEALER_SOURCES.map((source) => lookup({
    field: "deliveryCountry",
    watch: [source, "mode"],
    debounce: 250,
    fetch: async (values) => {
        if (values.mode === "edit") {
            return undefined;
        }
        const id = values[source];
        const dealer = id ? await getDealer(id) : undefined;
        return dealer?.country;
    },
}));
