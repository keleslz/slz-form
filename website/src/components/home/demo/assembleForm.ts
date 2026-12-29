import { behaviorsFor, FormController, type IBehavior } from "core-slz-form";
import type { AddressFields } from "./AddressFields";
import { citiesFor, COUNTRIES, reply, ROLES, type Mode, type Role } from "./addressData";
import { ComplementValidator } from "./ComplementValidator";
import type { KeptValues } from "./KeptValues";
import { PostcodeValidator, type PostcodeMessages } from "./PostcodeValidator";
import { slowSubmit } from "./slowSubmit";

/** How long the simulated server takes; long enough to see `loading`. */
const SERVER_MS = 550;
const SUBMIT_MS = 2000;

/** Everything the form needs from the view: the day, what was typed, the context, the wording. */
export interface AssembleParams {
    readonly day: number;
    readonly kept: KeptValues;
    readonly role: Role;
    readonly mode: Mode;
    readonly labels: {
        readonly countries: Readonly<Record<string, string>>;
        readonly roles: Readonly<Record<Role, string>>;
        readonly countryRequired: string;
        readonly postcodeRequired: string;
        readonly cityRequired: string;
        readonly complementTooLong: string;
        readonly postcode: PostcodeMessages;
    };
}

/** A brick with the day it arrives and, if any, the day it leaves. */
type Timed<T> = readonly [from: number, make: () => T, to?: number];

/**
 * The same form the API tab shows on that day: same fields, same validators,
 * same behaviors. Nothing is simulated — every verdict the Rendered tab displays
 * comes from this `FormController`.
 */
export function assembleForm(params: AssembleParams): FormController<AddressFields> {
    const { day, kept, labels } = params;
    const form = new FormController<AddressFields>({ name: "address" });
    const b = behaviorsFor(form);
    const since = <T,>(bricks: readonly Timed<T>[]): T[] =>
        bricks.filter(([from, , to]) => day >= from && (to === undefined || day < to)).map(([, make]) => make());
    const lockInEdit = (): IBehavior<string> =>
        b.lockWhile({ watch: ["mode", "role"], when: ({ mode, role }) => mode === "edit" && role !== "admin" });
    const options = <K extends string>(keys: readonly K[], names: Readonly<Record<K, string>>) =>
        keys.map((value) => ({ value, label: names[value] }));

    if (day >= 12) {
        form.field("role", {
            initialValue: params.role,
            behaviors: [b.loadOptions({ field: "role", fetch: () => Promise.resolve(options(ROLES, labels.roles)) })],
        });
        form.field("mode", { initialValue: params.mode });
    }
    // A technical field, never rendered, carries the wait: no visible field says `loading` wrongly.
    form.field("submitDelay", { behaviors: [slowSubmit(SUBMIT_MS)] });

    form.field("country", {
        initialValue: kept.country.value,
        required: day >= 2,
        requiredMessage: labels.countryRequired,
        behaviors: since<IBehavior<string>>([
            [1, () => b.loadOptions({ field: "country", fetch: () => Promise.resolve(options(COUNTRIES, labels.countries)) })],
            [12, lockInEdit],
        ]),
    });

    if (day >= 3) {
        form.field("postcode", {
            initialValue: kept.postcode.value,
            required: true,
            requiredMessage: labels.postcodeRequired,
            validator: day >= 5 ? new PostcodeValidator(day, labels.postcode) : undefined,
            behaviors: since<IBehavior<string>>([
                [4, () => b.lockUntilValid({ watch: ["country"] }), 14],
                [14, () => b.hideWhen({ watch: ["country"], when: ({ country }) => !country })],
                [6, () => b.clearOn({ watch: ["country"] })],
                [11, () => b.hideWhen({ watch: ["country"], when: ({ country }) => country === "AE" })],
                [13, lockInEdit],
            ]),
        });
    }

    if (day >= 7) {
        form.field("city", {
            initialValue: kept.city.value,
            required: true,
            requiredMessage: labels.cityRequired,
            behaviors: since<IBehavior<string>>([
                [8, () => b.loadOptions({
                    field: "city",
                    watch: ["country", "postcode"],
                    fetch: ({ country, postcode }) => reply(SERVER_MS, citiesFor(country, postcode).map((city) => ({ value: city, label: city }))),
                })],
                [9, () => b.lookup({
                    field: "city",
                    watch: ["country", "postcode"],
                    fetch: ({ country, postcode }) => {
                        const found = citiesFor(country, postcode);
                        return reply(SERVER_MS, found.length === 1 ? found[0] : undefined);
                    },
                })],
                [18, () => b.clearOn({ watch: ["country"] })],
            ]),
        });
    }

    if (day >= 15) {
        form.field("complement", {
            initialValue: kept.complement.value,
            validator: day >= 16 ? new ComplementValidator(labels.complementTooLong) : undefined,
            behaviors: since<IBehavior<string>>([
                [19, () => b.hideWhen({ watch: ["role"], when: ({ role }) => role !== "admin" })],
            ]),
        });
    }

    return form;
}
