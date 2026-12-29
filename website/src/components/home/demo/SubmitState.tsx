import type { UseFormResult } from "react-slz-form";
import clsx from "clsx";
import type { ReactNode } from "react";
import type { VisibleField } from "./AddressFields";
import type { DemoLabels } from "./useDemoLabels";
import styles from "./LiveForm.module.css";

interface Props {
    readonly state: UseFormResult;
    /** The payload `submit()` last accepted, to tell "accepted" from "ready again". */
    readonly accepted: string | null;
    readonly labels: DemoLabels;
}

/** The button reads the form only: its flags, and its errors by field. */
export function SubmitState({ state, accepted, labels }: Props): ReactNode {
    const blocked = Object.keys(state.errors);
    const submitting = state.hasFlag("submitting");
    const isField = (name: string): name is VisibleField => name in labels.fields;
    const fieldNames = blocked.filter(isField).map((name) => labels.fields[name]).join(", ");

    let why: string;
    let tone: string | undefined;
    if (submitting) {
        why = labels.submit.whyChecking;
    } else if (state.hasFlag("error")) {
        tone = styles.whyError;
        why = labels.submit.whyBlocked(fieldNames, blocked.length > 1);
    } else if (state.hasFlag("submitted") && accepted === JSON.stringify(state.values)) {
        tone = styles.whyValid;
        why = labels.submit.whyAccepted;
    } else if (state.hasFlag("loading")) {
        why = labels.submit.whyLoading;
    } else {
        tone = styles.whyValid;
        why = labels.submit.whyReady;
    }

    return (
        <div className={styles.send}>
            <div className={styles.sendState}>
                <span className={styles.flags}>
                    {state.flags.map((flag) => <span key={flag} className={clsx(styles.flag, styles[`flag_${flag}`])}>{flag}</span>)}
                </span>
                <p className={clsx(styles.why, tone)} aria-live="polite">{why}</p>
            </div>
            <button className={styles.submit} type="submit" disabled={state.hasAny("error", "submitting")}>
                {submitting ? labels.submit.checking : labels.submit.save}
            </button>
        </div>
    );
}
