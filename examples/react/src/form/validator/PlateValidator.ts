import { IValidator, type ValidationReport } from "core-slz-form";

/** Sept lettres ou chiffres, sur la forme stockée : la vue compacte à la saisie et formate à l'affichage (B60). */
export class PlateValidator extends IValidator<string> {
    static readonly FORMAT = "Plaque invalide : 7 lettres ou chiffres attendus";
    static readonly PATTERN = /^[A-Z0-9]{7}$/;

    protected validate(value: string, report: ValidationReport): void {
        report.errorIf(!PlateValidator.PATTERN.test(value), PlateValidator.FORMAT, { code: "format" });
    }
}
