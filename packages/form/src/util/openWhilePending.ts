import type { BehaviorState } from "../state";

/** Le champ est occupé mais reste utilisable : ce qu'on veut pour une recherche. */
export function openWhilePending(state: BehaviorState): BehaviorState {
    return state.loading();
}
