import { useEffect, useState } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

/** True when the reader asked for less motion: every animation of the page then stands still. */
export function useReducedMotion(): boolean {
    const [calm, setCalm] = useState(false);
    useEffect(() => {
        const media = window.matchMedia(QUERY);
        const sync = (): void => setCalm(media.matches);
        sync();
        media.addEventListener("change", sync);
        return () => media.removeEventListener("change", sync);
    }, []);
    return calm;
}
