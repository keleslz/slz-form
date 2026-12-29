import { translate } from "@docusaurus/Translate";
import clsx from "clsx";
import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./Implementation.module.css";

interface Props {
    readonly command: string;
}

const DONE_MS = 1600;

/** The install command of the chosen framework, and a button that copies it. */
export function InstallCommand({ command }: Props): ReactNode {
    const [copied, setCopied] = useState(false);
    const timer = useRef<number | null>(null);

    useEffect(() => () => {
        if (timer.current !== null) {
            window.clearTimeout(timer.current);
        }
    }, []);

    const copy = (): void => {
        if (!navigator.clipboard) {
            return;
        }
        void navigator.clipboard.writeText(command).then(() => {
            setCopied(true);
            if (timer.current !== null) {
                window.clearTimeout(timer.current);
            }
            timer.current = window.setTimeout(() => setCopied(false), DONE_MS);
        });
    };

    return (
        <div className={styles.install} role="group" aria-label={translate({ id: "home.impl.install", message: "Installation" })}>
            <code className={styles.installCmd}>{command}</code>
            {/* The label itself turns into "Copied": no aria-label, so assistive tech reads the change. */}
            <button
                type="button"
                aria-live="polite"
                className={clsx(styles.installCopy, copied && styles.installDone)}
                onClick={copy}
            >
                {copied
                    ? translate({ id: "home.impl.copied", message: "Copied" })
                    : translate({ id: "home.impl.copy", message: "Copy" })}
            </button>
        </div>
    );
}
