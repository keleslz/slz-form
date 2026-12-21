import { listDealerships } from "@/api";
import { loadOptions } from "../orderBehaviors";

/** La concession ouverte par la commande en cours n'est pas éligible (B43). */
export const loadDealershipOptions = loadOptions({
    field: "dealership",
    watch: ["deliveryCountry", "orderId"],
    fetch: ({ deliveryCountry, orderId }) => listDealerships({ country: deliveryCountry ?? "", orderId: orderId ?? "" }),
});
