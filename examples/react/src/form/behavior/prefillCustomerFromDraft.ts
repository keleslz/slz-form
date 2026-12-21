import { checkOrderNumber } from "@/api";
import { lookup } from "../orderBehaviors";
import { context } from "./context";

type CustomerField = "customerEmail" | "customerPhone" | "customerContact";

/**
 * Fabrique commune aux trois champs du client : préremplis depuis un brouillon
 * retrouvé par son n° (B46, B47). Chaque champ observe le n° et n'écrit que
 * chez lui.
 */
export const prefillCustomerFromDraft = (
    field: CustomerField,
    pick: (customer: { email: string; phone: string; contact: string }) => string,
) => lookup({
    field,
    watch: ["orderNumber"],
    debounce: 300,
    fetch: async ({ orderNumber }) => {
        if (!orderNumber) {
            return undefined;
        }
        const check = await checkOrderNumber(orderNumber, { mode: context("mode") ?? "create", orderId: context("orderId") ?? "" });
        return check.status === "draft" ? pick(check.customer) : undefined;
    },
});
