import clsx from "clsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { buildLines, tokenize, type Opened } from "./codeLines";
import styles from "./ApiTab.module.css";

interface Props {
    readonly day: number;
    readonly calm: boolean;
    /** Unfolding by hand pauses playback. */
    readonly onInteract: () => void;
}

const NO_FOLDS: Opened = new Set();

/**
 * The form as it is written that day, with the core alone. Untouched fields
 * are folded and unfold on click; the lines the day adds, removes or edits are
 * highlighted and brought into view without the scroll jumping around.
 */
export function ApiTab({ day, calm, onInteract }: Props): ReactNode {
    const lines = useMemo(buildLines, []);
    const [opened, setOpened] = useState<Opened>(NO_FOLDS);
    const [refold, setRefold] = useState<string | null>(null);
    const pre = useRef<HTMLPreElement>(null);
    const wasShown = useRef<ReadonlySet<number>>(new Set());

    // A new day closes what the reader had unfolded.
    useEffect(() => {
        setOpened(NO_FOLDS);
        setRefold(null);
    }, [day]);

    const shown = lines.map((line) => line.on(day, opened));
    const entering = new Set<number>();
    shown.forEach((on, i) => {
        if (on && !wasShown.current.has(i)) {
            entering.add(i);
        }
    });
    useEffect(() => {
        wasShown.current = new Set(shown.flatMap((on, i) => (on ? [i] : [])));
    });

    // Keep the day's marks in view, or the block that was just unfolded; never jump when they already are.
    useLayoutEffect(() => {
        const node = pre.current;
        if (!node) {
            return;
        }
        const behavior: ScrollBehavior = calm ? "auto" : "smooth";
        if (refold) {
            const head = node.querySelector<HTMLElement>(`[data-fold="${refold}"]`);
            head?.scrollIntoView({ block: "nearest", behavior });
            return;
        }
        const marks = node.querySelectorAll<HTMLElement>("[data-mark]");
        if (!marks.length || !node.clientHeight) {
            return;
        }
        const box = node.getBoundingClientRect();
        const top = marks[0].getBoundingClientRect().top - box.top + node.scrollTop;
        const bottom = marks[marks.length - 1].getBoundingClientRect().bottom - box.top + node.scrollTop;
        const margin = 24;
        if (top >= node.scrollTop + margin && bottom <= node.scrollTop + node.clientHeight - margin) {
            return;
        }
        const target = Math.max(0, top - (node.clientHeight - (bottom - top)) / 2);
        node.scrollTo({ top: Math.min(target, node.scrollHeight - node.clientHeight), behavior });
    }, [day, opened, refold, calm]);

    const toggle = (fold: string): void => {
        onInteract();
        setOpened((current) => {
            const next = new Set(current);
            if (next.has(fold)) {
                next.delete(fold);
            } else {
                next.add(fold);
            }
            return next;
        });
        setRefold(fold);
    };
    const onClick = (event: MouseEvent<HTMLElement>): void => {
        const fold = event.currentTarget.dataset.fold;
        if (fold && String(window.getSelection()) === "") {
            toggle(fold);
        }
    };
    const onKey = (event: KeyboardEvent<HTMLElement>): void => {
        const fold = event.currentTarget.dataset.fold;
        if (fold && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            toggle(fold);
        }
    };

    return (
        <pre className={styles.code} ref={pre}>
            {lines.map((line, i) => {
                if (!shown[i]) {
                    return null;
                }
                const mark = line.mark(day);
                // Clickable: a folded summary, or the first line of a block the reader unfolded. Not what the day opens.
                const folds = line.fold !== undefined && (line.folded || opened.has(line.fold));
                return (
                    <span
                        key={i}
                        className={clsx(styles.line, mark && styles[`mark_${mark}`], folds && styles.folds, entering.has(i) && !calm && styles.enter)}
                        data-mark={mark && mark !== "dim" ? mark : undefined}
                        data-fold={folds ? line.fold : undefined}
                        role={folds ? "button" : undefined}
                        tabIndex={folds ? 0 : undefined}
                        aria-expanded={folds ? !line.folded : undefined}
                        onClick={folds ? onClick : undefined}
                        onKeyDown={folds ? onKey : undefined}
                    >
                        {tokenize(line.text).map((token, j) =>
                            token.kind ? <span key={j} className={styles[`t_${token.kind}`]}>{token.text}</span> : token.text,
                        )}
                        {"\n"}
                    </span>
                );
            })}
        </pre>
    );
}
