import { translate } from "@docusaurus/Translate";
import clsx from "clsx";
import type { ReactNode } from "react";
import type { Player as PlayerState } from "./usePlayer";
import styles from "./Player.module.css";

interface Props {
    readonly player: PlayerState;
    readonly count: number;
}

/** Previous, play or pause, next, and a draggable timeline with a tick per day. */
export function Player({ player, count }: Props): ReactNode {
    const { day } = player.position;
    const progress = ((day - 1) / (count - 1)) * 100;
    return (
        <div className={styles.player} role="group" aria-label={translate({ id: "home.demo.player.label", message: "Player" })}>
            <button type="button" className={styles.ctl} onClick={player.prev} disabled={day <= 1} aria-label={translate({ id: "home.demo.player.prev", message: "Previous day" })}>
                ◀
            </button>
            <button
                type="button"
                className={clsx(styles.ctl, styles.play)}
                onClick={player.toggle}
                aria-label={player.playing
                    ? translate({ id: "home.demo.player.pause", message: "Pause" })
                    : translate({ id: "home.demo.player.play", message: "Play" })}
            >
                {player.playing ? "❚❚" : "▶"}
            </button>
            <button type="button" className={styles.ctl} onClick={player.next} disabled={day >= count} aria-label={translate({ id: "home.demo.player.next", message: "Next day" })}>
                ▶
            </button>
            <div className={styles.scrub}>
                <input
                    className={styles.range}
                    type="range"
                    min={1}
                    max={count}
                    step={1}
                    value={day}
                    style={{ background: `linear-gradient(to right, var(--ifm-color-primary) ${progress}%, var(--slz-border) ${progress}%)` }}
                    aria-label={translate({ id: "home.demo.player.position", message: "Position in time" })}
                    onPointerDown={player.stop}
                    onChange={(event) => { player.stop(); player.goTo(Number(event.target.value)); }}
                />
                <div className={styles.ticks} aria-hidden="true">
                    {Array.from({ length: count }, (_, i) => i + 1).map((d) => (
                        <span key={d} className={clsx(d <= day && styles.tickDone)} data-label={d === 1 || d % 5 === 0 ? translate({ id: "home.demo.player.tick", message: "D{day}" }, { day: d }) : ""} />
                    ))}
                </div>
            </div>
            <span className={styles.pos}>
                {translate({ id: "home.demo.player.pos", message: "day {day} / {count}" }, { day, count })}
            </span>
        </div>
    );
}
