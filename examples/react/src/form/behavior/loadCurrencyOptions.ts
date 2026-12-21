import { listCurrencies } from "@/api";
import { type VehicleOrderFields } from "../fields";
import { watched } from "../orderBehaviors";
import { extraBehaviorsFor } from "./extraBehaviorsFor";

const { loadOptionsThen } = extraBehaviorsFor<VehicleOrderFields>();

/** La devise par défaut ne s'applique que si le champ est vide : en édition, la devise enregistrée n'est pas écrasée (B33). */
export const loadCurrencyOptions = loadOptionsThen({
    field: "currency",
    watch: ["deliveryCountry"],
    fetch: (ctx) => listCurrencies(watched(ctx, "deliveryCountry")?.value ?? ""),
    then: (ctx, options) => {
        const first = options[0];
        if (first !== undefined && ctx.getValue() === undefined) {
            ctx.setValue(first.value);
        }
        return ctx.state.unlock();
    },
});
