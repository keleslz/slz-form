import type { BehaviorState } from "../state";

/** Le champ est occupé et verrouillé : ce qu'on veut quand on va écrire dedans. */
export function lockedWhilePending(state: BehaviorState): BehaviorState {
    return state.loading().lock();
}
