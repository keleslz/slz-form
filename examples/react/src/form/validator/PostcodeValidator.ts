import { type FieldNameOf, IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";
import type { VehicleOrderFields } from "../fields";

/**
 * Le format dépend du pays de livraison : la règle est rejouée quand il change
 * (B30). Sans pays, ou pour un pays sans motif connu, rien n'est contraint :
 * l'obligation du pays est la sienne, pas celle du code postal.
 */
export class PostcodeValidator extends IValidator<string> {
    static readonly FORMAT = "Code postal invalide pour le pays de livraison";
    /** Le motif par pays. */
    static readonly PATTERNS: Readonly<Record<string, RegExp>> = {
        FR: /^\d{5}$/,
        DE: /^\d{5}$/,
        ES: /^\d{5}$/,
        CH: /^\d{4}$/,
    };
    override readonly watch: readonly FieldNameOf<VehicleOrderFields>[] = ["deliveryCountry"];

    protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
        const country = ctx.watched("deliveryCountry")?.value;
        const pattern = typeof country === "string" ? PostcodeValidator.PATTERNS[country] : undefined;
        report.errorIf(pattern !== undefined && !pattern.test(value), PostcodeValidator.FORMAT, { code: "format" });
    }
}
