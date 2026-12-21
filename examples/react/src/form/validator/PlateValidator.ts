import { type FieldNameOf, IValidator, type ValidationContext, type ValidationReport } from "slz-form";
import { watched } from "../orderBehaviors";
import type { VehicleOrderFields } from "../fields";
import { compactPlate } from "@/formatter";


/**
 * Tolérante aux deux formes — `AB-123-CD` comme `AB123CD` — puisque la vue
 * formate et que le champ stocke compact (B60). Le pays décide du motif (B30).
 */
export class PlateValidator extends IValidator<string> {
    static readonly FORMAT = "Plaque invalide pour le pays de livraison";
    /** Le motif par pays, sur la forme compacte. */
    static readonly PATTERNS: Readonly<Record<string, RegExp>> = {
        FR: /^[A-Z]{2}\d{3}[A-Z]{2}$/,
        DE: /^[A-Z]{1,3}[A-Z]{1,2}\d{1,4}$/,
    };
    /** Pour un pays sans motif connu. */
    static readonly FALLBACK = /^[A-Z0-9]{4,10}$/;
    override readonly watch: readonly FieldNameOf<VehicleOrderFields>[] = ["deliveryCountry"];

    protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
        const country = watched(ctx, "deliveryCountry")?.value;
        const pattern = (country === undefined ? undefined : PlateValidator.PATTERNS[country]) ?? PlateValidator.FALLBACK;
        report.errorIf(!pattern.test(compactPlate(value)), PlateValidator.FORMAT, { code: "format" });
    }
}
