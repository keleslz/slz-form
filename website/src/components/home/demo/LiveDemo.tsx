import type { FormController } from "core-slz-form";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AddressFields, VisibleField } from "./AddressFields";
import type { Mode, Role } from "./addressData";
import { assembleForm } from "./assembleForm";
import { NOTHING_KEPT, type KeptValues } from "./KeptValues";
import { LiveForm } from "./LiveForm";
import { useDemoLabels } from "./useDemoLabels";

interface Props {
    readonly day: number;
}

interface Built {
    readonly day: number;
    readonly form: FormController<AddressFields>;
    readonly kept: KeptValues;
}

/**
 * One real `FormController` per day, assembled with the same calls as the API
 * tab. What the reader typed survives the change of day: the next form starts
 * from it. The context (role, mode) is written into the form's own fields once
 * they exist, on day 12.
 */
export function LiveDemo({ day }: Props): ReactNode {
    const labels = useDemoLabels();
    const [role, setRole] = useState<Role>("admin");
    const [mode, setMode] = useState<Mode>("create");
    const context = useRef({ role, mode });
    context.current = { role, mode };

    const [built, setBuilt] = useState<Built>(() => ({
        day,
        kept: NOTHING_KEPT,
        form: assembleForm({ day, kept: NOTHING_KEPT, role, mode, labels: labels.form }),
    }));

    useEffect(() => {
        if (built.day === day) {
            return;
        }
        const keep = (name: VisibleField): KeptValues[VisibleField] => {
            const field = built.form.get(name);
            return field ? { value: field.snapshot.value, touched: field.hasFlag("touched") } : built.kept[name];
        };
        const kept: KeptValues = {
            country: keep("country"),
            postcode: keep("postcode"),
            city: keep("city"),
            complement: keep("complement"),
        };
        const { role: currentRole, mode: currentMode } = context.current;
        setBuilt({ day, kept, form: assembleForm({ day, kept, role: currentRole, mode: currentMode, labels: labels.form }) });
    }, [day, built, labels]);

    // Unmounts the day's form when the next one replaces it, or when the demo leaves
    // the page: the hooks only release the fields they render, not role, mode or submitDelay.
    useEffect(() => () => built.form.unmount(), [built]);

    useEffect(() => {
        built.form.get("role")?.change(role);
        built.form.get("mode")?.change(mode);
    }, [built, role, mode]);

    return (
        <LiveForm
            key={built.day}
            day={built.day}
            form={built.form}
            kept={built.kept}
            role={role}
            mode={mode}
            labels={labels}
            onRole={setRole}
            onMode={setMode}
        />
    );
}
