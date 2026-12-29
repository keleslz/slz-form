import { translate } from "@docusaurus/Translate";
import { useMemo } from "react";
import type { VisibleField } from "./AddressFields";
import type { PostcodeFormat, Role } from "./addressData";
import type { AssembleParams } from "./assembleForm";

/** Every word the demo shows or reports. English here, French in `i18n/fr/code.json`. */
export interface DemoLabels {
    readonly form: AssembleParams["labels"];
    readonly fields: Readonly<Record<VisibleField, string>>;
    readonly hidden: string;
    readonly placeholders: {
        readonly pickCountry: string;
        readonly searching: string;
        readonly cities: (count: number) => string;
        readonly writeCity: string;
        readonly postcode: (format: PostcodeFormat) => string;
    };
    readonly context: {
        readonly signedIn: string;
        readonly mode: string;
        readonly roles: Readonly<Record<Role, string>>;
        readonly create: string;
        readonly edit: string;
        readonly note: string;
    };
    readonly submit: {
        readonly save: string;
        readonly checking: string;
        readonly whyChecking: string;
        readonly whyBlocked: (fields: string, several: boolean) => string;
        readonly whyAccepted: string;
        readonly whyLoading: string;
        readonly whyReady: string;
    };
}

export function useDemoLabels(): DemoLabels {
    return useMemo(() => {
        const hints: Record<PostcodeFormat["hint"], string> = {
            fr: translate({ id: "home.demo.postcode.hint.fr", message: "5 digits in France" }),
            be: translate({ id: "home.demo.postcode.hint.be", message: "4 digits in Belgium" }),
            ch: translate({ id: "home.demo.postcode.hint.ch", message: "4 digits in Switzerland" }),
            chStrict: translate({ id: "home.demo.postcode.hint.chStrict", message: "4 digits in Switzerland, no leading 0" }),
        };
        const roles: Record<Role, string> = {
            admin: translate({ id: "home.demo.role.admin", message: "admin" }),
            sales: translate({ id: "home.demo.role.sales", message: "sales rep" }),
        };
        return {
            form: {
                countries: {
                    FR: translate({ id: "home.demo.country.FR", message: "France" }),
                    BE: translate({ id: "home.demo.country.BE", message: "Belgium" }),
                    CH: translate({ id: "home.demo.country.CH", message: "Switzerland" }),
                    AE: translate({ id: "home.demo.country.AE", message: "United Arab Emirates" }),
                },
                roles,
                countryRequired: translate({ id: "home.demo.required.country", message: "The country is required" }),
                postcodeRequired: translate({ id: "home.demo.required.postcode", message: "The postcode is required" }),
                cityRequired: translate({ id: "home.demo.required.city", message: "The city is required" }),
                complementTooLong: translate({ id: "home.demo.complement.tooLong", message: "60 characters at most" }),
                postcode: {
                    invalidFormat: translate({ id: "home.demo.postcode.invalid", message: "Invalid format" }),
                    hint: (format) => hints[format.hint],
                },
            },
            fields: {
                country: translate({ id: "home.demo.field.country", message: "Country" }),
                postcode: translate({ id: "home.demo.field.postcode", message: "Postcode" }),
                city: translate({ id: "home.demo.field.city", message: "City" }),
                complement: translate({ id: "home.demo.field.complement", message: "Complement" }),
            },
            hidden: translate({ id: "home.demo.field.hidden", message: "hidden: out of the verdict, still in the payload" }),
            placeholders: {
                pickCountry: translate({ id: "home.demo.placeholder.pickCountry", message: "pick a country" }),
                searching: translate({ id: "home.demo.placeholder.searching", message: "searching…" }),
                cities: (count) => translate({ id: "home.demo.placeholder.cities", message: "{count} cities suggested" }, { count }),
                writeCity: translate({ id: "home.demo.placeholder.writeCity", message: "write the city" }),
                postcode: (format) => translate({ id: "home.demo.placeholder.postcode", message: "{hint}, e.g. {example}" }, { hint: hints[format.hint], example: format.example }),
            },
            context: {
                signedIn: translate({ id: "home.demo.context.signedIn", message: "Signed in" }),
                mode: translate({ id: "home.demo.context.mode", message: "Mode" }),
                roles,
                create: translate({ id: "home.demo.context.create", message: "create" }),
                edit: translate({ id: "home.demo.context.edit", message: "edit" }),
                note: translate({ id: "home.demo.context.note", message: "no rule reads them yet" }),
            },
            submit: {
                save: translate({ id: "home.demo.submit.save", message: "Save" }),
                checking: translate({ id: "home.demo.submit.checking", message: "Checking…" }),
                whyChecking: translate({ id: "home.demo.submit.whyChecking", message: "submit() is checking the form." }),
                whyBlocked: (fields, several) => several
                    ? translate({ id: "home.demo.submit.whyBlocked.several", message: "Not submittable: {fields} block it." }, { fields })
                    : translate({ id: "home.demo.submit.whyBlocked.one", message: "Not submittable: {fields} blocks it." }, { fields }),
                whyAccepted: translate({ id: "home.demo.submit.whyAccepted", message: "Accepted: submit() returned true." }),
                whyLoading: translate({ id: "home.demo.submit.whyLoading", message: "Submittable: submit() will wait for the loading to end." }),
                whyReady: translate({ id: "home.demo.submit.whyReady", message: "Submittable." }),
            },
        };
    }, []);
}
