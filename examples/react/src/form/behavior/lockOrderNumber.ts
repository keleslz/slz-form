import { lockWhile as lockWhileRaw, type FieldNameOf, type IBehavior } from "core-slz-form";
import { type VehicleOrderFields } from "../fields";
import { watched } from "../orderBehaviors";

const WATCH: readonly FieldNameOf<VehicleOrderFields>[] = ["autoNumbering", "mode", "channel"];

/**
 * Verrouillé une fois attribué automatiquement, ou en édition sur le web (B23,
 * B24). Si l'attribution échoue, le champ reste libre (B52). Le `lockWhile`
 * bas niveau, parce que la condition lit aussi la **valeur** du champ.
 */
export const lockOrderNumber: IBehavior<string> = lockWhileRaw<string>((ctx) => {
    const assigned = watched(ctx, "mode")?.value === "create"
        && watched(ctx, "autoNumbering")?.value === true
        && ctx.getValue() !== undefined;
    const editedOnWeb = watched(ctx, "mode")?.value === "edit" && watched(ctx, "channel")?.value === "web";
    return assigned || editedOnWeb;
}, WATCH);
