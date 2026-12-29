import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

/** Time between two days during playback. */
export const STEP_MS = 2500;

/** Where the player stands, and whether the last move was a playback step — the timeline lands harder then. */
export interface Position {
    readonly day: number;
    readonly arrives: boolean;
}

export interface Player {
    readonly position: Position;
    readonly playing: boolean;
    readonly goTo: (day: number, arrives?: boolean) => void;
    readonly prev: () => void;
    readonly next: () => void;
    readonly toggle: () => void;
    /** Stops playback for good: the reader took the controls. */
    readonly stop: () => void;
}

/**
 * The player of the demo. Playback starts by itself when the demo scrolls
 * into view, pauses when it leaves and resumes on return only if it was
 * running; a pause asked by the reader stays a pause.
 */
export function usePlayer(count: number, root: RefObject<HTMLElement | null>, calm: boolean): Player {
    const [position, setPosition] = useState<Position>({ day: 1, arrives: false });
    const [playing, setPlaying] = useState(false);
    const dayRef = useRef(1);
    const playingRef = useRef(false);
    const resumeRef = useRef(false);
    const timer = useRef<number | null>(null);

    const goTo = useCallback((day: number, arrives = false): void => {
        const next = Math.min(count, Math.max(1, day));
        dayRef.current = next;
        setPosition({ day: next, arrives });
    }, [count]);

    const halt = useCallback((): void => {
        if (timer.current !== null) {
            window.clearInterval(timer.current);
            timer.current = null;
        }
        playingRef.current = false;
        setPlaying(false);
    }, []);

    const stop = useCallback((): void => {
        resumeRef.current = false;
        halt();
    }, [halt]);

    const play = useCallback((): void => {
        halt();
        if (dayRef.current >= count) {
            goTo(1);
        }
        playingRef.current = true;
        setPlaying(true);
        timer.current = window.setInterval(() => {
            goTo(dayRef.current + 1, true);
            if (dayRef.current >= count) {
                stop();
            }
        }, STEP_MS);
    }, [count, goTo, halt, stop]);

    useEffect(() => halt, [halt]);

    // Autoplay follows the viewport, and never starts for a reader who asked for less motion.
    useEffect(() => {
        if (calm) {
            stop();
            return;
        }
        const node = root.current;
        if (!node || !("IntersectionObserver" in window)) {
            return;
        }
        resumeRef.current = true;
        const observer = new IntersectionObserver((entries) => {
            const ratio = entries[entries.length - 1]?.intersectionRatio ?? 0;
            if (ratio >= 0.4 && resumeRef.current && !playingRef.current) {
                resumeRef.current = false;
                play();
            } else if (ratio < 0.15 && playingRef.current) {
                halt();
                resumeRef.current = true;
            }
        }, { threshold: [0, 0.15, 0.4] });
        observer.observe(node);
        return () => {
            observer.disconnect();
            halt();
        };
    }, [root, calm, play, halt, stop]);

    return {
        position,
        playing,
        goTo,
        prev: () => { stop(); goTo(dayRef.current - 1); },
        next: () => { stop(); goTo(dayRef.current + 1, true); },
        toggle: () => { if (playingRef.current) { stop(); } else { play(); } },
        stop,
    };
}
