import { watched } from "../orderBehaviors";
import { DebouncedWhenValidator } from "./DebouncedWhenValidator";
import { OrderNumberValidator } from "./OrderNumberValidator";

/** En édition, vérifié à chaque frappe mais une seule fois par salve (B51) ; en création, tout de suite. */
export const orderNumberRules = new DebouncedWhenValidator(new OrderNumberValidator(), {
    delay: 300,
    watch: ['mode'],
    when: (ctx) => watched(ctx, "mode")?.value === "edit",
});
