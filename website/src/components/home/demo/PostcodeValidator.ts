import { IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";
import { postcodeFormat, type PostcodeFormat } from "./addressData";

/** The messages the validator may report, already translated by the view. */
export interface PostcodeMessages {
    readonly invalidFormat: string;
    readonly hint: (format: PostcodeFormat) => string;
}

/**
 * The postcode rule of the demo, as written on a given day. It reads the
 * country through `watch`, so the engine re-runs it whenever the country
 * changes. From day 10 the message says what is expected instead of
 * "Invalid format"; from day 17 the Swiss format rejects a leading zero
 * (that part lives in `postcodeFormat`).
 */
export class PostcodeValidator extends IValidator<string> {
    override readonly watch = ["country"];

    constructor(
        private readonly day: number,
        private readonly messages: PostcodeMessages,
    ) {
        super();
    }

    protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
        const country = ctx.watched("country")?.value;
        const format = postcodeFormat(typeof country === "string" ? country : undefined, this.day);
        if (!format) {
            return;
        }
        report.errorIf(!format.pattern.test(value), this.day >= 10 ? this.messages.hint(format) : this.messages.invalidFormat);
    }
}
