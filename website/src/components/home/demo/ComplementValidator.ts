import { IValidator, type ValidationReport } from "core-slz-form";

/** The complement must fit in sixty characters. */
export class ComplementValidator extends IValidator<string> {
    constructor(private readonly message: string) {
        super();
    }

    protected validate(value: string, report: ValidationReport): void {
        report.errorIf(value.length > 60, this.message);
    }
}
