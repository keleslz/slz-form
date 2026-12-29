import { type FieldNameOf, IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";
import { checkOrderNumber } from "@/api";
import { watched } from "../orderBehaviors";
import type { VehicleOrderFields } from "../fields";

/**
 * Le n° de commande : format, puis existence côté serveur (B46, B51).
 *
 * Il lit le **contexte** — mode et id de l'enregistrement — comme n'importe quel
 * champ observé : en édition, son propre numéro n'est pas un conflit. Les
 * règles diffèrent donc entre création et édition sans dupliquer la classe (B64).
 */
export class OrderNumberValidator extends IValidator<string> {
    static readonly FORMAT = "Format attendu : CMD-0000";
    static readonly TAKEN = "Ce numéro de commande existe déjà";
    static readonly PATTERN = /^CMD-\d{4}$/;
    override readonly watch: readonly FieldNameOf<VehicleOrderFields>[] = ["mode", "orderId"];

    protected async validate(value: string, report: ValidationReport, ctx: ValidationContext): Promise<void> {
        if (!OrderNumberValidator.PATTERN.test(value)) {
            report.error(OrderNumberValidator.FORMAT, { code: "format" });
            return;
        }
        const mode = watched(ctx, "mode")?.value ?? "create";
        const orderId = watched(ctx, "orderId")?.value ?? "";
        const check = await checkOrderNumber(value, { mode, orderId });
        if (ctx.signal.aborted) {
            return;
        }
        report.errorIf(check.status === "taken", OrderNumberValidator.TAKEN, { code: "taken" });
    }
}
