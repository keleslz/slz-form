import { DebouncedWhenValidator } from "./DebouncedWhenValidator";
import { OrderNumberValidator } from "./OrderNumberValidator";

/**
 * Le n° de commande, différé selon le mode : en édition, vérifié à chaque
 * frappe mais une seule fois par salve (B51) ; en création, tout de suite. La
 * règle elle-même est `OrderNumberValidator` ; celle-ci ne fait qu'en régler
 * le rythme. Une instance par champ, comme toute règle : le timer et
 * l'abonnement qu'elle porte sont ceux de ce champ.
 */
export class DebouncedOrderNumberValidator extends DebouncedWhenValidator<string> {
    static readonly DELAY = 300;

    constructor() {
        super(new OrderNumberValidator(), {
            delay: DebouncedOrderNumberValidator.DELAY,
            watch: ["mode"],
            when: (ctx) => ctx.watched("mode")?.value === "edit",
        });
    }
}
