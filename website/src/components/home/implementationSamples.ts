/**
 * The code of the implementation card. Identical in every language of the
 * site: the comments are part of the sample, and they stay in English.
 */

export const BEHAVIORS = `import { behaviorsFor } from "core-slz-form";
import type { AddressFields } from "./addressForm";
import { listCities, listCountries } from "./addressApi";

const { clearOn, loadOptions, lockUntilValid } = behaviorsFor<AddressFields>();

// Locks the field as long as the value of country is not valid.
export const lockWithoutCountry = lockUntilValid({ watch: ["country"] });

// Clears the value of the field carrying this behavior when country changes.
export const clearOnCountryChange = clearOn({ watch: ["country"] });

// Loads the options of country asynchronously, once, when the field mounts.
export const loadCountryOptions = loadOptions({ field: "country", fetch: () => listCountries() });

// Loads the options of city on mount, then when country or postcode changes, debounced by 300 ms.
// On reload, the chosen value is kept and the field stays usable: loading, not locked.
export const loadCityOptions = loadOptions({
    field: "city",
    watch: ["country", "postcode"],
    debounce: 300,
    resetOnReload: false,
    pending: (state) => state.loading(),
    fetch: async ({ country, postcode, value }) => {
        const cities = await listCities(country, postcode, { includeId: value });
        return cities.map((city) => ({ value: city.id, label: city.name }));
    },
});`;

export const VALIDATOR_SIMPLE = `import { IValidator, type ValidationReport } from "core-slz-form";

// Rejects the value of the field unless it is exactly 5 digits.
export class PostcodeValidator extends IValidator<string> {
    protected validate(value: string, report: ValidationReport): void {
        report.errorIf(!/^\\d{5}$/.test(value), "5 digits expected");
    }
}`;

export const VALIDATOR_BY_COUNTRY = `import { IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";

// Rejects the value of the field when its format does not match the value of country.
export class PostcodeValidator extends IValidator<string> {
    static readonly PATTERNS: Record<string, RegExp> = { FR: /^\\d{5}$/, BE: /^\\d{4}$/ };

    // Subscribes to country: when its value changes, validate() runs again.
    override readonly watch = ["country"];

    protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
        // ctx.watched() gives read-only access to the country field, or null if it does not exist yet.
        // .value is its current value, even invalid, or undefined when nothing is chosen.
        const country = ctx.watched("country")?.value;

        // Without a known country, there is no format to check.
        const pattern = typeof country === "string" ? PostcodeValidator.PATTERNS[country] : undefined;
        report.errorIf(pattern !== undefined && !pattern.test(value), "Invalid format for this country");
    }
}`;

export const VALIDATOR_ASYNC = `import { IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";
import { postcodeExists } from "./addressApi";

// Asks the API whether the postcode exists: the field is loading until the answer.
export class PostcodeValidator extends IValidator<string> {
    protected async validate(value: string, report: ValidationReport, ctx: ValidationContext): Promise<void> {
        // ctx.signal aborts the call if the field unmounts before the answer.
        const exists = await postcodeExists(value, { signal: ctx.signal });
        report.errorIf(!exists, "Unknown postcode");
    }
}`;

export const VALIDATOR_LIBRARY = `import { IValidator, type ValidationReport } from "core-slz-form";
import { z } from "zod";

// Delegates the rule to Zod: the schema judges the value, the validator hands its errors to the field.
export class PostcodeValidator extends IValidator<string> {
    static readonly SCHEMA = z.string().regex(/^\\d{5}$/, "5 digits expected");

    protected validate(value: string, report: ValidationReport): void {
        const result = PostcodeValidator.SCHEMA.safeParse(value);
        result.error?.issues.forEach((issue) => report.error(issue.message));
    }
}`;

export const VANILLA_FIELD = `import type { TextFieldProps } from "./TextFieldProps";
import { formOf } from "./form/register";

export function createTextField(props: TextFieldProps): HTMLElement {
    // Finds the form by its name and declares the field on it, with its rules and reactions.
    const field = formOf(props.form).field(props.name, {
        required: props.required,
        validator: props.validator,
        behaviors: props.behaviors,
    });

    const label = document.createElement("label");
    const input = document.createElement("input");
    const help = document.createElement("small");
    const spinner = document.createElement("span");
    spinner.className = "spinner";
    spinner.setAttribute("aria-label", "loading");
    input.placeholder = props.placeholder ?? "";
    label.append(props.label, input, spinner, help);

    // 1. The field drives the input.
    field.listen(() => {
        // Flags describe the state of the field: "locked", "error"… The library updates them, the component reads them.
        label.hidden = field.hasFlag("invisible");
        input.value = field.snapshot.value ?? "";
        // Disabled when the field is "locked" or "readonly".
        input.disabled = field.hasAny("locked", "readonly");
        // Busy: a load or an async rule is running. Show it, without blocking the typing.
        spinner.hidden = !field.hasFlag("loading");
        input.setAttribute("aria-busy", String(field.hasFlag("loading")));
        help.textContent = (field.hasFlag("error") ? field.snapshot.error : props.hint) ?? "";
    });

    // 2. The input tells the field.
    input.addEventListener("input", () => field.change(input.value));
    input.addEventListener("focus", () => field.focus());
    input.addEventListener("blur", () => field.blur());

    return label;
}`;

export const VANILLA_VIEW = `import { PostcodeValidator } from "./PostcodeValidator";
import { clearOnCountryChange, lockWithoutCountry } from "./addressBehaviors";
import { addressForm } from "./addressForm";
import { createTextField } from "./createTextField";

const view = document.querySelector<HTMLFormElement>("#address")!;

view.prepend(
    createTextField({
        form: "address",
        name: "postcode",
        label: "Postcode",
        placeholder: "75001",
        required: true,
        validator: new PostcodeValidator(),
        behaviors: [lockWithoutCountry, clearOnCountryChange],
        hint: "5 digits in France, 4 in Belgium",
    }),
    createTextField({
        form: "address",
        name: "city",
        label: "City",
        placeholder: "Paris",
        required: true,
        behaviors: [lockWithoutCountry, clearOnCountryChange],
    }),
);

view.addEventListener("submit", async (event) => {
    event.preventDefault();

    // submit() sends nothing: it locks the fields, runs every validation and shows the errors.
    // It returns true when the form is valid, false otherwise.
    if (await addressForm.submit()) {
        // Everything is valid: sending the values to your API is up to you.
        console.log(addressForm.values());
    }
});

// Starts the form: activates all its fields, runs their behaviors and a first silent validation.
// A field that is not mounted is ignored by submit() and left out of values().
addressForm.mount();`;

export const REACT_FIELD = `import type { TextFieldProps } from "./TextFieldProps";
import { useFieldOf } from "./form/register";

export function TextField(props: TextFieldProps) {
    // Finds the form by its name and declares the field on it, with its rules and reactions.
    const field = useFieldOf(props.form, {
        name: props.name,
        required: props.required,
        validator: props.validator,
        behaviors: props.behaviors,
    });

    // Flags describe the state of the field: "locked", "error"… The library updates them, the component reads them.
    if (field.hasFlag("invisible")) {
        return null;
    }

    return (
        <label>
            {props.label} {field.hasFlag("required") && "*"}
            <input
                placeholder={props.placeholder}
                // 1. The field drives the input.
                value={field.value ?? ""}
                // Disabled when the field is "locked" or "readonly".
                disabled={field.hasAny("locked", "readonly")}
                // Busy: a load or an async rule is running. Show it, without blocking the typing.
                aria-busy={field.hasFlag("loading")}
                // 2. The input tells the field.
                onChange={(event) => field.onChange(event.target.value)}
                onFocus={field.onFocus}
                onBlur={field.onBlur}
            />
            {field.hasFlag("loading") && <span className="spinner" aria-label="loading" />}
            <small>{field.hasFlag("error") ? field.error : props.hint}</small>
        </label>
    );
}`;

export const REACT_VIEW = `import type { FormEvent } from "react";
import { PostcodeValidator } from "./PostcodeValidator";
import { clearOnCountryChange, lockWithoutCountry } from "./addressBehaviors";
import { addressForm } from "./addressForm";
import { TextField } from "./TextField";

export function AddressView() {
    async function save(event: FormEvent) {
        event.preventDefault();

        // submit() sends nothing: it locks the fields, runs every validation and shows the errors.
        // It returns true when the form is valid, false otherwise.
        if (await addressForm.submit()) {
            // Everything is valid: sending the values to your API is up to you.
            console.log(addressForm.values());
        }
    }

    return (
        <form onSubmit={save}>
            <TextField
                form="address"
                name="postcode"
                label="Postcode"
                placeholder="75001"
                required
                validator={new PostcodeValidator()}
                behaviors={[lockWithoutCountry, clearOnCountryChange]}
                hint="5 digits in France, 4 in Belgium"
            />
            <TextField
                form="address"
                name="city"
                label="City"
                placeholder="Paris"
                required
                behaviors={[lockWithoutCountry, clearOnCountryChange]}
            />
            <button>Save</button>
        </form>
    );
}`;
