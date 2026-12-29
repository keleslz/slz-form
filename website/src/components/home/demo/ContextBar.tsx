import clsx from "clsx";
import type { ReactNode } from "react";
import { MODES, ROLES, type Mode, type Role } from "./addressData";
import type { DemoLabels } from "./useDemoLabels";
import styles from "./LiveForm.module.css";

interface Props {
    readonly role: Role;
    readonly mode: Mode;
    /** From day 12 the role and the mode are fields of the form; before, no rule reads them. */
    readonly live: boolean;
    readonly labels: DemoLabels["context"];
    readonly onRole: (role: Role) => void;
    readonly onMode: (mode: Mode) => void;
}

/** Who is signed in, and whether the address is being created or edited. */
export function ContextBar({ role, mode, live, labels, onRole, onMode }: Props): ReactNode {
    const modeLabel: Record<Mode, string> = { create: labels.create, edit: labels.edit };
    return (
        <div className={styles.ctx}>
            <span className={styles.ctxLabel}>{labels.signedIn}</span>
            <span className={styles.seg} role="group" aria-label={labels.signedIn}>
                {ROLES.map((value) => (
                    <button key={value} type="button" className={clsx(value === role && styles.segOn)} aria-pressed={value === role} onClick={() => onRole(value)}>
                        {labels.roles[value]}
                    </button>
                ))}
            </span>
            <span className={styles.ctxLabel}>{labels.mode}</span>
            <span className={styles.seg} role="group" aria-label={labels.mode}>
                {MODES.map((value) => (
                    <button key={value} type="button" className={clsx(value === mode && styles.segOn)} aria-pressed={value === mode} onClick={() => onMode(value)}>
                        {modeLabel[value]}
                    </button>
                ))}
            </span>
            {!live && <span className={styles.ctxNote}>{labels.note}</span>}
        </div>
    );
}
