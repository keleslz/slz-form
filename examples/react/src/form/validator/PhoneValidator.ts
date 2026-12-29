import { IValidator, type ValidationReport } from "core-slz-form";

/**
 * Trois états (B58) : vide valide, invalide, ou une forme connue — nationale
 * `0612345678` ou internationale `+33612345678`. La saisie a déjà perdu ses
 * séparateurs ; la mise en E.164 se fait au chargement et à l'envoi (B59).
 */
export class PhoneValidator extends IValidator<string> {
    static readonly FORMAT = "Numéro de téléphone invalide";
    static readonly PATTERN = /^(\+\d{8,15}|0\d{9})$/;

    protected validate(value: string, report: ValidationReport): void {
        report.errorIf(!PhoneValidator.PATTERN.test(value), PhoneValidator.FORMAT, { code: "format" });
    }
}
