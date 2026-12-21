import { getDealer } from "@/api";
import { lookup } from "../orderBehaviors";
import { DEALER_SOURCES } from "./dealerSources";

type DealerTarget = "dealerName" | "dealerCode" | "dealerAddress";

/**
 * Deux recherches remplissent le même ensemble (B37) : une réaction par
 * source, qui ne lit que la sienne. La dernière recherche modifiée gagne, et
 * un choix par code après un choix par nom remplace bien le concessionnaire.
 */
export const lookupDealerField = (field: DealerTarget, pick: (dealer: { name: string; code: string; address: string }) => string) =>
    DEALER_SOURCES.map((source) => lookup({
        field,
        watch: [source],
        debounce: 250,
        fetch: async (values) => {
            const id = values[source];
            const dealer = id ? await getDealer(id) : undefined;
            return dealer ? pick(dealer) : undefined;
        },
    }));
