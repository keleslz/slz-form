import { type FieldNameOf, IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";
import { watched } from "../orderBehaviors";
import type { VehicleOrderFields } from "../fields";

/**
 * « Obligatoire si » : la règle décide elle-même de l'obligation, donc elle
 * demande à voir les valeurs vides (`validateWhenEmpty`) et observe le champ
 * qui la conditionne.
 */
export class MonthlyAmountValidator extends IValidator<number> {
    static readonly REQUIRED = "Montant obligatoire quand un financement est demandé";
    static readonly POSITIVE = "Le montant doit être strictement positif";
    override readonly watch: readonly FieldNameOf<VehicleOrderFields>[] = ["financing"];
    override readonly validateWhenEmpty = true;

    protected validate(value: number | undefined, report: ValidationReport, ctx: ValidationContext): void {
        const financing = watched(ctx, "financing")?.value === true;
        if (value === undefined) {
            report.errorIf(financing, MonthlyAmountValidator.REQUIRED, { code: "required" });
            return;
        }
        report.errorIf(!(value > 0), MonthlyAmountValidator.POSITIVE, { code: "range" });
    }
}
