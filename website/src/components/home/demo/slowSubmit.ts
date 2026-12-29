import type { IBehavior } from "core-slz-form";
import { reply } from "./addressData";

/**
 * Without anything asynchronous to wait for, `submit()` finishes before the
 * screen repaints. A technical field, never rendered, carries this wait so the
 * `submitting` flag can be seen — and no visible field says `loading` wrongly.
 */
export function slowSubmit(ms: number): IBehavior<string> {
    return {
        onSubmit: (ctx) => {
            ctx.push(ctx.state.loading());
            return reply(ms, null).then(() => ctx.state.idle());
        },
    };
}
