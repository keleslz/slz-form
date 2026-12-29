import { IValidator, type ValidationReport } from "core-slz-form";
import { vinError } from "./vin";

/** Somme de contrôle réelle (ISO 3779), sur un champ facultatif (B61). Le message dit quoi corriger. */
export class VinValidator extends IValidator<string> {
    protected validate(value: string, report: ValidationReport): void {
        // vinError is not full integrated to the validator cause it serves for 2 different contexts: slz-form and React pure validation
        // But in real app it should be fully integrated with the validator system (here !)
        const error = vinError(value);
        if (error !== undefined) {
            report.error(error, { code: "checksum" });
        }
    }
}
