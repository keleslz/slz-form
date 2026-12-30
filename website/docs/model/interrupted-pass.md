---
id: interrupted-pass
title: An interrupted pass is not a verdict
sidebar_position: 3
description: A pass is interrupted when it cannot finish, and what the engine publishes then is neither "valid" nor the previous verdict.
---

# An interrupted pass is not a verdict

A **pass** is one run of a validator on one value, every rule it contains, or
one call of a behavior's hook. A pass is **interrupted** when it cannot finish:
a rule throws an error, a network call fails.

The tempting shortcut is *"the pass finished, so I have a verdict"*. It is
wrong as soon as a rule breaks. Here is what the engine publishes:

| The validator's pass | What the field gets |
|---|---|
| complete | the verdict: `valid`, or `error` with the issues found |
| interrupted, after another rule refused the value | that refusal, it comes from a rule that did conclude |
| interrupted, with no refusal | a blocking issue with `code: "unverified"` (message: `"Validation unavailable"`) |

A network that went down is not a verdict. No one judged the value, and
calling it valid would let through what the rule might have refused. Keeping
the previous verdict would be wrong too: it was given on *another* value.

The failure itself is recorded in `form.engineErrors`, with
`scope: "validator"` and the rule's name, see
[Engine errors](../guides/engine-errors.md).

A rule whose promise **never settles** is an interrupted pass too. When
`submit()` stops waiting (`settleTimeout`), the pass is abandoned: the field
keeps a refusal that another rule already gave in that pass, or gets the
blocking `"unverified"` issue, never its previous verdict.

This also holds when the rule re-validates a value that changed while
`submit()` was waiting, see [Settings](../guides/submit.md#settings). Give
your network calls a time limit, `AbortSignal.timeout(ms)`, so that they
always settle.

## Choosing to tolerate a failure

A rule that would rather let the value through when its check is unavailable
catches the failure and says so. It has then **concluded**, and the submission
can go through:

```ts
import { IValidator, type ValidationReport } from "core-slz-form";

class Available extends IValidator<string> {
    protected async validate(value: string, report: ValidationReport) {
        try {
            const taken = await isTaken(value);
            report.errorIf(taken, "Already taken", { code: "taken" });
        } catch {
            report.warn("Check unavailable", { code: "offline" });
        }
    }
}
```

A synchronous rule that throws, `new URL(value)` on a malformed string,
`JSON.parse`, is an interrupted pass like any other: the value is blocked as
`unverified`. To give the user a precise message instead, catch the error and
report it:

```ts
class HttpsOnly extends IValidator<string> {
    protected validate(value: string, report: ValidationReport): void {
        let url: URL;
        try {
            url = new URL(value);
        } catch {
            report.error("Not a valid URL", { code: "format" });
            return;
        }
        report.errorIf(url.protocol !== "https:", "Use an https:// address", { code: "https" });
    }
}
```

The engine does not choose between "block" and "let through": the rule
decides, by reporting, or not.

## On the behavior side: `loading` follows the work in flight

The same idea applies to a behavior's `loading` flag. A pass is **open** from
the call of its hook until it finishes, a synchronous hook when it returns, an
asynchronous hook when its promise settles, and it stays open after that only
if it finished by asking for `loading` (see below). A behavior brings `loading`
to its field if and only if one of its open passes asked for it, not because
a write said `loading` last. (The field is also `loading` while its validator
runs an `async` rule.)

Two consequences when you write a behavior by hand:

- **a pass that finishes does not turn off the `loading` of another one.**
  `ctx.state` is the set of the behavior's current flags; a hook that returns
  `ctx.state.idle()` only says "this pass has finished";
- **what counts is how the pass finishes.** For a synchronous hook, it is its
  return value, or, if it returns nothing, its last `ctx.push`; for an
  asynchronous hook, the value its promise resolves to. So a `loading` pushed
  during an `await` turns off when the promise settles, unless the hook
  returns `loading` again:

```ts
onChange: async (ctx) => {
    ctx.push(ctx.state.loading());
    await prepare();
    sendInBackground(() => ctx.push(ctx.state.idle()));
    return ctx.state.loading();   // still loading until the callback above runs
},
```

Without this rule, a late response that says nothing would keep the field busy
forever. A field left `loading` this way is released when the `settleTimeout`
of `submit()` expires, when the field unmounts, or by `reset()`.
