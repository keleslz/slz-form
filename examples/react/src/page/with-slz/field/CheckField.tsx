import { countRender } from "@/component/renderCounter";
import type { FormName } from "@/form/Forms";
import { errorOf } from "./errorOf";
import type { FieldProps, FieldsOfType } from "./FieldProps";
import { REQUIRED_MESSAGE } from "./messages";
import { useFieldOf } from "@/form/register";

/** Case + libellé sur une ligne ; les flags à droite. */
export function CheckField<F extends FormName, K extends FieldsOfType<F, boolean>>(props: FieldProps<F, K, boolean>) {
    const { form, name, label, hint, required, initialValue, validator, behaviors } = props;
    const field = useFieldOf<F, K, boolean>(form, { name, required, requiredMessage: REQUIRED_MESSAGE, initialValue, validator, behaviors });
    const renders = countRender(`${form}:${name}`);

    if (field.hasFlag("invisible")) {
        return null;
    }

    const showError = field.hasFlag("error");
    return (
        <div className={`ocheck${showError ? " ocheck--error" : ""}`} data-field={name}>
            <input
                type="checkbox"
                checked={field.value === true}
                disabled={field.hasAny("locked", "readonly")}
                onChange={(event) => field.onChange(event.target.checked)}
                onBlur={field.onBlur}
            />
            <span className="ocheck__label">{label}</span>
            <span className="ocheck__flags">
                {field.flags.map((badge) => (
                    <span key={badge} className={`chip chip--${badge}`}>{badge}</span>
                ))}
                <span className="chip chip--renders" title="rendus de ce champ">↻ {renders}</span>
            </span>
            {(showError || hint) && <p className="ocheck__helper">{showError ? errorOf(field) : hint}</p>}
        </div>
    );
}
