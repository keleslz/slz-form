import { type FieldNameOf, IValidator, type ValidationContext, type ValidationReport } from "slz-form";
import { watched } from "../orderBehaviors";
import type { VehicleOrderFields } from "../fields";


/** Le format dépend du pays de livraison : la règle est rejouée quand il change (B30). */
export class PostcodeValidator extends IValidator<string> {
    static readonly FORMAT = "Code postal invalide pour le pays de livraison";
    /** Le motif par pays ; un pays absent ne contraint pas le format. */
    static readonly PATTERNS: Readonly<Record<string, RegExp>> = {
        FR: /^\d{5}$/,
        DE: /^\d{5}$/,
        ES: /^\d{5}$/,
        CH: /^\d{4}$/,
    };
    override readonly watch: readonly FieldNameOf<VehicleOrderFields>[] = ["deliveryCountry"];

    protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
        const country = watched(ctx, "deliveryCountry")?.value;
        const pattern = country === undefined ? undefined : PostcodeValidator.PATTERNS[country];
        report.errorIf(pattern !== undefined && !pattern.test(value.trim()), PostcodeValidator.FORMAT, { code: "format" });
    }
}
