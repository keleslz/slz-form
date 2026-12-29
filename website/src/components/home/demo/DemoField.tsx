import type { hooksFor } from "react-slz-form";
import clsx from "clsx";
import { useId, type ReactNode } from "react";
import type { AddressFields, VisibleField } from "./AddressFields";
import { postcodeFormat } from "./addressData";
import type { DemoLabels } from "./useDemoLabels";
import styles from "./LiveForm.module.css";

interface Props {
    /** The typed hook of the day's form: `name` is checked against `AddressFields`. */
    readonly useField: ReturnType<typeof hooksFor<AddressFields>>["useField"];
    readonly name: VisibleField;
    readonly day: number;
    /** The current country, for the postcode's placeholder. */
    readonly country: string | undefined;
    readonly labels: DemoLabels;
}

/** The flags every mounted field carries at rest; the others are worth showing. */
const AT_REST: readonly string[] = ["idle", "mounted"];

/**
 * One field of the demo, drawn from its snapshot and nothing else. The field
 * already exists on the form with its rules and behaviors; the hook only
 * subscribes to it and ties it to the component's life.
 */
export function DemoField({ useField, name, day, country, labels }: Props): ReactNode {
    const field = useField({ name });
    const listId = useId();
    const hidden = field.hasFlag("invisible");
    const locked = field.hasAny("locked", "readonly");
    const flags = field.flags.filter((flag) => !AT_REST.includes(flag));

    const placeholder = (): string => {
        if (name === "postcode") {
            const format = day >= 5 ? postcodeFormat(country, day) : null;
            if (format) {
                return labels.placeholders.postcode(format);
            }
            return locked && !country ? labels.placeholders.pickCountry : "";
        }
        if (name === "city") {
            if (field.hasFlag("loading")) {
                return labels.placeholders.searching;
            }
            return field.options.length > 1 ? labels.placeholders.cities(field.options.length) : labels.placeholders.writeCity;
        }
        return "";
    };

    const control = (): ReactNode => {
        if (name === "country") {
            return (
                <select value={field.value ?? ""} disabled={locked} onChange={(event) => field.onChange(event.target.value || undefined)} onFocus={field.onFocus} onBlur={field.onBlur}>
                    <option value="">—</option>
                    {field.options.map((option) => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
            );
        }
        return (
            <>
                <input
                    type="text"
                    inputMode={name === "postcode" ? "numeric" : undefined}
                    list={name === "city" ? listId : undefined}
                    placeholder={placeholder()}
                    value={field.value ?? ""}
                    disabled={locked}
                    aria-busy={field.hasFlag("loading")}
                    onChange={(event) => field.onChange(event.target.value === "" ? undefined : event.target.value)}
                    onFocus={field.onFocus}
                    onBlur={field.onBlur}
                />
                {name === "city" && (
                    <datalist id={listId}>
                        {field.options.map((option) => <option key={option.value} value={option.value} />)}
                    </datalist>
                )}
            </>
        );
    };

    return (
        <label
            className={clsx(
                styles.field,
                hidden && styles.fieldHidden,
                locked && styles.fieldLocked,
                field.hasFlag("error") && styles.fieldInvalid,
                field.hasFlag("valid") && field.value && styles.fieldValid,
            )}
            data-field={name}
        >
            <span className={styles.fieldLabel}>
                {labels.fields[name]}
                {hidden && <em className={styles.fieldHiddenNote}>{labels.hidden}</em>}
            </span>
            <span className={styles.flags}>
                {flags.map((flag) => <span key={flag} className={clsx(styles.flag, styles[`flag_${flag}`])}>{flag}</span>)}
            </span>
            {!hidden && control()}
            {!hidden && <em className={styles.issue}>{field.hasFlag("error") ? field.error : ""}</em>}
        </label>
    );
}
