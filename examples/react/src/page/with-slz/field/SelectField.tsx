import { OutlinedFieldShell } from "@/component/OutlinedFieldShell";
import type { FormName } from "@/form/Forms";
import { errorOf } from "./errorOf";
import type { FieldProps, FieldsOfType } from "./FieldProps";
import { REQUIRED_MESSAGE } from "./messages";
import { useFieldOf } from "@/form/register";

/** Un select ; ses options viennent d'une réaction, statique ou distante. */
export function SelectField<F extends FormName, K extends FieldsOfType<F, string>>(props: FieldProps<F, K, string> & { placeholder?: string }) {
    const { form, name, label, hint, required, initialValue, validator, behaviors, placeholder = "—" } = props;
    const field = useFieldOf<F, K, string>(form, { name, required, requiredMessage: REQUIRED_MESSAGE, initialValue, validator, behaviors });

    if (field.hasFlag("invisible")) {
        return null;
    }

    return (
        <OutlinedFieldShell
            id={`${form}:${name}`} name={name} label={label} hint={hint}
            required={field.hasFlag("required")} showError={field.hasFlag("error")} error={errorOf(field)}
            isLoading={field.hasFlag("loading")} badges={field.flags}
        >
            <select
                value={field.value ?? ""}
                disabled={field.hasAny("locked", "readonly")}
                onChange={(event) => field.onChange(event.target.value || undefined)}
                onBlur={field.onBlur}
                onFocus={field.onFocus}
            >
                <option value="">{placeholder}</option>
                {field.options.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                ))}
            </select>
        </OutlinedFieldShell>
    );
}
