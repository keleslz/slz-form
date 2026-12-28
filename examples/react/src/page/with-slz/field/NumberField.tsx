import { OutlinedFieldShell } from "@/component/OutlinedFieldShell";
import type { FormName } from "@/form/Forms";
import { errorOf } from "./errorOf";
import type { FieldProps, FieldsOfType } from "./FieldProps";
import { REQUIRED_MESSAGE } from "./messages";
import { useFieldOf } from "@/form/register";

/** Un champ numérique ; vide, la valeur est `undefined`. */
export function NumberField<F extends FormName, K extends FieldsOfType<F, number>>(props: FieldProps<F, K, number> & { min?: number; step?: number }) {
    const { form, name, label, hint, required, initialValue, validator, behaviors, min, step } = props;
    const field = useFieldOf<F, K, number>(form, { name, required, requiredMessage: REQUIRED_MESSAGE, initialValue, validator, behaviors });

    if (field.hasFlag("invisible")) {
        return null;
    }

    return (
        <OutlinedFieldShell
            id={`${form}:${name}`} name={name} label={label} hint={hint}
            required={field.hasFlag("required")} showError={field.hasFlag("error")} error={errorOf(field)}
            isLoading={field.hasFlag("loading")} badges={field.flags}
        >
            <input
                type="number"
                min={min}
                step={step}
                value={field.value ?? ""}
                disabled={field.hasAny("locked", "readonly")}
                onChange={(event) => field.onChange(event.target.value === "" ? undefined : event.target.valueAsNumber)}
                onBlur={field.onBlur}
                onFocus={field.onFocus}
            />
        </OutlinedFieldShell>
    );
}
