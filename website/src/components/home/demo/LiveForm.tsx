import type { FormController } from "core-slz-form";
import { hooksFor } from "react-slz-form";
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { VISIBLE_FIELDS, type AddressFields } from "./AddressFields";
import type { Mode, Role } from "./addressData";
import { ContextBar } from "./ContextBar";
import { DemoField } from "./DemoField";
import type { KeptValues } from "./KeptValues";
import { SubmitState } from "./SubmitState";
import type { DemoLabels } from "./useDemoLabels";
import styles from "./LiveForm.module.css";

interface Props {
    readonly day: number;
    readonly form: FormController<AddressFields>;
    readonly kept: KeptValues;
    readonly role: Role;
    readonly mode: Mode;
    readonly labels: DemoLabels;
    readonly onRole: (role: Role) => void;
    readonly onMode: (mode: Mode) => void;
}

/**
 * The form of the day on screen, through `react-slz-form`: the context bar,
 * one component per existing field, and the submit button that says whether
 * the form can go and why not. Mounted anew for each day (`key`), so the hooks
 * bind to the day's `FormController`.
 */
export function LiveForm({ day, form, kept, role, mode, labels, onRole, onMode }: Props): ReactNode {
    const hooks = useMemo(() => hooksFor(form), [form]);
    const state = hooks.useForm();
    const [accepted, setAccepted] = useState<string | null>(null);

    // A field the reader had touched shows its verdict again on the new day.
    useEffect(() => {
        for (const name of VISIBLE_FIELDS) {
            if (kept[name].touched) {
                form.get(name)?.blur();
            }
        }
    }, [form, kept]);

    const save = (event: FormEvent): void => {
        event.preventDefault();
        void state.submit().then((ok) => {
            if (ok) {
                setAccepted(JSON.stringify(form.snapshot.values));
            }
        });
    };

    const country = state.values.country;
    return (
        <>
            <ContextBar role={role} mode={mode} live={day >= 12} labels={labels.context} onRole={onRole} onMode={onMode} />
            <form className={styles.form} autoComplete="off" onSubmit={save}>
                {VISIBLE_FIELDS.filter((name) => form.has(name)).map((name) => (
                    <DemoField key={name} useField={hooks.useField} name={name} day={day} country={typeof country === "string" ? country : undefined} labels={labels} />
                ))}
                <SubmitState state={state} accepted={accepted} labels={labels} />
            </form>
        </>
    );
}
