import { lockWhile } from "../orderBehaviors";

/** Verrouillé tant que la reprise n'est pas cochée. */
export const lockWithoutTradeIn = lockWhile({ watch: ["tradeIn"], when: ({ tradeIn }) => tradeIn !== true });
