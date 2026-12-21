import { IValidator, type ValidationReport } from "slz-form";

/** Ne s'exprime que sur une valeur non vide : un email facultatif laissé blanc passe (B56). */
export class EmailValidator extends IValidator<string> {
    static readonly FORMAT = "Adresse email invalide";
    static readonly PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    protected validate(value: string, report: ValidationReport): void {
        report.errorIf(!EmailValidator.PATTERN.test(value.trim()), EmailValidator.FORMAT, { code: "format" });
    }
}
