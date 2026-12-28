import type { AnyUiFlag } from "./AnyUiFlag";
import { RESERVED_FLAGS } from "./RESERVED_FLAGS";

/** Vrai si ce mot appartient au moteur et n'est pas à prendre. */
export function isReservedFlag(flag: AnyUiFlag): boolean {
    return RESERVED_FLAGS.some((reserved) => reserved === flag);
}
