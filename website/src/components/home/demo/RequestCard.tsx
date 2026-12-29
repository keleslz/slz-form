import { translate } from "@docusaurus/Translate";
import clsx from "clsx";
import { forwardRef } from "react";
import type { Day } from "./useDays";
import styles from "./Requests.module.css";

interface Props {
    readonly day: number;
    readonly entry: Day;
    readonly today: boolean;
    readonly onPick: (day: number) => void;
}

/** One request of the product manager, and the brick that answered it. */
export const RequestCard = forwardRef<HTMLLIElement, Props>(function RequestCard({ day, entry, today, onPick }, ref) {
    return (
        <li ref={ref} className={clsx(styles.entry, today && styles.today)} data-day={day} onClick={() => onPick(day)}>
            <span className={styles.entryDay}>{translate({ id: "home.demo.day", message: "Day {day}" }, { day })}</span>
            <span className={styles.entryWhat}>{translate({ id: "home.demo.quote", message: "“{brief}”" }, { brief: entry.brief })}</span>
            <span>
                {entry.bricks.map(([change, text], i) => (
                    <span key={i} className={clsx(styles.brick, styles[`brick_${change}`])}>{text}</span>
                ))}
            </span>
        </li>
    );
});
