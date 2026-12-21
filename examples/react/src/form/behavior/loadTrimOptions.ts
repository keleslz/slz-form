import { listTrims } from "@/api";
import { type VehicleOrderFields } from "../fields";
import { watched } from "../orderBehaviors";
import { extraBehaviorsFor } from "./extraBehaviorsFor";

const { loadOptionsThen } = extraBehaviorsFor<VehicleOrderFields>();

/** Les finitions du modèle : la première par défaut si le champ est vide, et select figé s'il n'y a qu'un choix (B31, B32). */
export const loadTrimOptions = loadOptionsThen({
    field: "trim",
    watch: ["model"],
    fetch: (ctx) => listTrims(watched(ctx, "model")?.value ?? ""),
    then: (ctx, options) => {
        const first = options[0];
        if (first !== undefined && ctx.getValue() === undefined) {
            ctx.setValue(first.value);
        }
        return options.length === 1 ? ctx.state.lock() : ctx.state.unlock();
    },
});
