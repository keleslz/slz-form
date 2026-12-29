import { translate } from "@docusaurus/Translate";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { RequestCard } from "./RequestCard";
import type { Day } from "./useDays";
import type { Position } from "./usePlayer";
import styles from "./Requests.module.css";

interface Props {
    readonly days: readonly Day[];
    readonly position: Position;
    readonly calm: boolean;
    readonly onPick: (day: number) => void;
}

const SOFT = "cubic-bezier(0.22, 1, 0.36, 1)";
const IMPACT_MS = 260;

/**
 * The requests, newest on top. The cards stay in place; only the new one
 * arrives. During playback it lands hard — red fading to white — and the older
 * ones slide under it; dragged by hand, cards just slide.
 */
export function Requests({ days, position, calm, onPick }: Props): ReactNode {
    const { day, arrives } = position;
    const list = useRef<HTMLOListElement>(null);
    const cards = useRef(new Map<number, HTMLLIElement>());
    const before = useRef(new Map<number, number>());
    const shownDay = useRef(0);

    // FLIP: where every card was before this render, measured on the last one.
    useLayoutEffect(() => {
        const node = list.current;
        const from = shownDay.current;
        shownDay.current = day;
        if (!node) {
            return;
        }
        const previous = before.current;
        before.current = new Map([...cards.current].map(([d, card]) => [d, card.offsetTop - node.scrollTop]));
        node.scrollTop = 0;
        if (calm || from === 0 || typeof node.animate !== "function") {
            return;
        }
        const slam = arrives && day === from + 1;
        for (const [d, card] of cards.current) {
            card.getAnimations().forEach((animation) => animation.cancel());
            const was = previous.get(d);
            if (was === undefined) {
                if (!slam) {
                    card.animate([{ opacity: 0, transform: "translateY(-10px)" }, { opacity: 1, transform: "none" }], { duration: 380, easing: SOFT });
                }
                continue;
            }
            const dy = was - card.offsetTop;
            if (!dy) {
                continue;
            }
            if (!slam) {
                card.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 450, easing: SOFT });
                continue;
            }
            // The older ones wait for the impact, get kicked too far, then settle; the wave fades going down.
            const depth = day - d;
            const kick = Math.max(3, 18 - depth * 5);
            card.animate([
                { transform: `translateY(${dy}px)`, easing: "cubic-bezier(0.1, 0.8, 0.3, 1)" },
                { transform: `translateY(${kick}px) rotate(${depth % 2 ? 0.7 : -0.5}deg)`, offset: 0.35, easing: "ease-in-out" },
                { transform: `translateY(${-kick / 4}px)`, offset: 0.7, easing: "ease-out" },
                { transform: "none" },
            ], { duration: 560, delay: IMPACT_MS + (depth - 1) * 35, fill: "backwards" });
        }
        const newest = cards.current.get(day);
        if (slam && newest) {
            land(newest, node);
        }
    }, [day, arrives, calm]);

    const shown = days.slice(0, day).map((entry, i) => ({ entry, day: i + 1 })).reverse();
    return (
        <>
            <p className={styles.label}>{translate({ id: "home.demo.requests", message: "Requests from the product manager" })}</p>
            <ol className={styles.timeline} ref={list}>
                {shown.map(({ entry, day: d }) => (
                    <RequestCard
                        key={d}
                        ref={(el) => { if (el) { cards.current.set(d, el); } else { cards.current.delete(d); } }}
                        day={d}
                        entry={entry}
                        today={d === day}
                        onPick={onPick}
                    />
                ))}
            </ol>
        </>
    );
}

let ghost: HTMLElement | null = null;

/**
 * The new request falls from above the list; the red of its arrival fades out.
 * A copy flies instead of the card itself: the list scrolls, so anything that
 * leaves its box would be clipped by a straight edge.
 */
function land(card: HTMLLIElement, list: HTMLOListElement): void {
    const host = list.parentElement;
    const clone = card.cloneNode(true);
    if (!host || !(clone instanceof HTMLElement)) {
        return;
    }
    ghost?.remove();
    const at = card.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    clone.classList.add(styles.ghost);
    clone.setAttribute("aria-hidden", "true");
    clone.style.left = `${at.left - box.left - host.clientLeft}px`;
    clone.style.top = `${at.top - box.top - host.clientTop}px`;
    clone.style.width = `${at.width}px`;
    host.appendChild(clone);
    ghost = clone;

    const total = 620;
    const hit = IMPACT_MS / total;
    for (const node of [card, clone]) {
        node.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25, easing: "ease-out" }, { opacity: 0 }], { duration: 2200, pseudoElement: "::before" });
    }
    card.animate([{ opacity: 0 }, { opacity: 0 }], { duration: total });
    const flight = clone.animate([
        { opacity: 0, transform: "translateY(-70px) scale(1.4) rotate(-4deg)", easing: "cubic-bezier(0.6, 0, 0.9, 0.4)" },
        { opacity: 1, offset: hit * 0.45, transform: "translateY(-48px) scale(1.28) rotate(-3deg)", easing: "cubic-bezier(0.7, 0, 1, 0.6)" },
        { opacity: 1, offset: hit, transform: "translateY(5px) scale(1.02, 0.86)", boxShadow: "0 0 0 5px rgba(239, 68, 68, 0.45)", easing: "ease-out" },
        { opacity: 1, offset: hit + 0.2, transform: "translateY(-4px) scale(0.99, 1.05)", boxShadow: "0 0 0 12px rgba(239, 68, 68, 0.14)", easing: "ease-in-out" },
        { opacity: 1, transform: "none", boxShadow: "0 0 0 18px rgba(239, 68, 68, 0)" },
    ], { duration: total, fill: "forwards" });
    flight.onfinish = () => {
        clone.remove();
        if (ghost === clone) {
            ghost = null;
        }
    };
    list.animate([{ transform: "none" }, { transform: "translate(-3px, 4px)" }, { transform: "translate(3px, -2px)" }, { transform: "translate(-1px, 1px)" }, { transform: "none" }], { duration: 260, delay: IMPACT_MS });
}
