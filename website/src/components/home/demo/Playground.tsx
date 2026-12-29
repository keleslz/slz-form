import BrowserOnly from "@docusaurus/BrowserOnly";
import { translate } from "@docusaurus/Translate";
import clsx from "clsx";
import { useRef, useState, type ReactNode } from "react";
import { useReducedMotion } from "../useReducedMotion";
import { ApiTab } from "./ApiTab";
import { LiveDemo } from "./LiveDemo";
import { Player } from "./Player";
import { Requests } from "./Requests";
import { DAY_COUNT, useDays } from "./useDays";
import { usePlayer } from "./usePlayer";
import styles from "./Playground.module.css";

type Tab = "api" | "rendered";

/**
 * The demo window: the form of the day on the left (as written, or rendered
 * through the engine), the product manager's requests and the player on the
 * right. Any hand on a control stops playback for good.
 */
export function Playground(): ReactNode {
    const root = useRef<HTMLDivElement>(null);
    const calm = useReducedMotion();
    const days = useDays();
    const player = usePlayer(DAY_COUNT, root, calm);
    const [tab, setTab] = useState<Tab>("api");
    const { day } = player.position;

    const pick = (target: number): void => {
        player.stop();
        player.goTo(target);
    };
    const tabs: readonly { readonly id: Tab; readonly label: string }[] = [
        { id: "api", label: translate({ id: "home.demo.tab.api", message: "API" }) },
        { id: "rendered", label: translate({ id: "home.demo.tab.rendered", message: "Rendered" }) },
    ];

    return (
        <section aria-label={translate({ id: "home.demo.label", message: "A form that grows, day after day" })}>
            <div className={styles.window} ref={root}>
                <div className={styles.bar} aria-hidden="true">
                    <span className={clsx(styles.light, styles.close)} />
                    <span className={clsx(styles.light, styles.reduce)} />
                    <span className={clsx(styles.light, styles.expand)} />
                </div>
                <div className={styles.grid}>
                    <div className={styles.render}>
                        <div className={styles.tabs} role="tablist" aria-label={translate({ id: "home.demo.tabs", message: "View" })}>
                            {tabs.map(({ id, label }) => (
                                <button
                                    key={id}
                                    id={`pg-tab-${id}`}
                                    type="button"
                                    role="tab"
                                    className={clsx(styles.tab, tab === id && styles.tabOn)}
                                    aria-selected={tab === id}
                                    aria-controls={`pg-pane-${id}`}
                                    onClick={() => setTab(id)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <div id="pg-pane-api" role="tabpanel" aria-labelledby="pg-tab-api" className={styles.pane} hidden={tab !== "api"}>
                            <ApiTab day={day} calm={calm} onInteract={player.stop} />
                        </div>
                        <div
                            id="pg-pane-rendered"
                            role="tabpanel"
                            aria-labelledby="pg-tab-rendered"
                            className={clsx(styles.pane, styles.paneRendered)}
                            hidden={tab !== "rendered"}
                        >
                            {/* The adapter's hooks have no server snapshot: the live form exists in the browser only. */}
                            <BrowserOnly fallback={<div className={styles.placeholder} />}>
                                {() => <LiveDemo day={day} />}
                            </BrowserOnly>
                        </div>
                    </div>
                    <div className={styles.history}>
                        <Requests days={days} position={player.position} calm={calm} onPick={pick} />
                        <Player player={player} count={DAY_COUNT} />
                    </div>
                </div>
            </div>
        </section>
    );
}
