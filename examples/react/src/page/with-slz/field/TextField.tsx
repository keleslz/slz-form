import { useId } from "react";
import { OutlinedFieldShell } from "@/component/OutlinedFieldShell";
import type { FormName } from "@/form/Forms";
import { errorOf } from "./errorOf";
import type { FieldProps, FieldsOfType } from "./FieldProps";
import { REQUIRED_MESSAGE } from "./messages";
import { useFieldOf } from "@/form/register";

export type TextKind = "text" | "email" | "tel" | "password";

/**
 * Un champ texte. Il **déclare** le champ au formulaire nommé en props, avec ce
 * qu'il reçoit, puis affiche en lisant des flags. `format` et `parse` servent à
 * une valeur stockée sous une forme et affichée sous une autre, ou à filtrer
 * la saisie. Les suggestions sont celles du navigateur, sans contraindre.
 */
export function TextField<F extends FormName, K extends FieldsOfType<F, string>>(props: FieldProps<F, K, string> & {
    kind?: TextKind;
    placeholder?: string;
    maxLength?: number;
    suggest?: boolean;
    format?: (stored: string) => string;
    parse?: (typed: string) => string;
}) {
    const { form, name, label, hint, required, initialValue, validator, behaviors, kind = "text", placeholder, maxLength, suggest, format, parse } = props;
    const field = useFieldOf<F, K, string>(form, { name, required, requiredMessage: REQUIRED_MESSAGE, initialValue, validator, behaviors });
    const listId = useId();

    if (field.hasFlag("invisible")) {
        return null;
    }

    const value = field.value ?? "";
    const suggestions = suggest ? field.options : [];
    return (
        <OutlinedFieldShell
            id={`${form}:${name}`} name={name} label={label} hint={hint}
            required={field.hasFlag("required")} showError={field.hasFlag("error")} error={errorOf(field)}
            isLoading={field.hasFlag("loading")} badges={field.flags}
        >
            <input
                type={kind}
                value={format ? format(value) : value}
                placeholder={placeholder}
                maxLength={maxLength}
                disabled={field.hasAny("locked", "readonly")}
                list={suggestions.length > 0 ? listId : undefined}
                onChange={(event) => field.onChange(parse ? parse(event.target.value) : event.target.value)}
                onBlur={field.onBlur}
                onFocus={field.onFocus}
            />
            {suggestions.length > 0 && (
                <datalist id={listId} data-testid="suggestions">
                    {suggestions.map((option) => (
                        <option key={option.value} value={option.value} />
                    ))}
                </datalist>
            )}
        </OutlinedFieldShell>
    );
}
