---
id: engine-errors
title: Engine errors
sidebar_position: 7
description: Where an error thrown by your behavior or validator code goes — form.engineErrors, hook-error and guard-violation.
---

# Engine errors

When **your code** throws inside the engine — a behavior hook rejects, a
validation rule crashes, an engine guard is violated — nobody is there to catch
it: the promise that carries it is awaited by no one. The engine catches it,
keeps the form working, and records it on the form. It **never logs to the
console**.

You read those records when you have a reason to — after a refused submission,
in a debug panel, in a test:

```ts
if (!(await form.submit())) {
    for (const err of form.engineErrors) {
        reportToSentry(err);
    }
}
```

:::caution The ready-made helpers handle their own failures
`prefill`, `lookup`, `loadOptions` and `suggest` catch the failure of their
`fetch` themselves, so **nothing** reaches `engineErrors`:

- `prefill` and `lookup` leave the value unchanged and return to `idle`;
- `loadOptions` and `suggest` publish an empty option list; `loadOptions` also
  calls its `onError` option, if you gave one.

To know about those failures, catch inside your `fetch`, or use `onError`:

```ts
import { behaviorsFor } from "core-slz-form";

const { loadOptions } = behaviorsFor(form);

const modelOptions = loadOptions({
    field: "model",
    watch: ["brand"],
    fetch: ({ brand }) => fetchModels(brand),
    onError: (error) => reportToSentry(error),
});
```

What `engineErrors` records is what **your own** behavior hooks and validators
throw or reject.
:::

:::warning This is not how you read validation errors
A value refused by a rule is not an engine error: read it with
`field.snapshot.errors`, `field.snapshot.issues` or `field.hasFlag("error")`.
`engineErrors` only contains what **threw**.
:::

## Failures: what broke around a field

An engine error is a **design fault** or an uncaught crash. Most of what fails
at runtime is neither: a fetch that rejects inside `loadOptions`, a lookup whose
API is down, a remote rule that times out. The helpers catch those and leave the
field in a sane state — empty list, value kept — and the engine catches what a
hand-written hook throws. None of that is a validation issue: a failed load does
not make the user's value wrong, so it never enters `errors` or the verdict.

It is not swallowed either. Every caught failure is recorded **on the field**:

```ts
field.hasFlag("failed");     // at least one failure is recorded
field.failures;              // [{ scope: "behavior", hook: "onMount", source: "loadOptions", error, at }]
form.hasFlag("failed");      // any mounted field has one
form.failures;               // keyed by field name
```

- `scope` says whether a behavior or a validator failed; `hook` which hook was
  running (`validate` for a rule); `source` who failed — the helper, the rule's
  class name, or the behavior's class name (`behavior` for a plain object).
- A failure is **replaced** by the next reaction of the same source. For a
  behavior, that is its next mount, change or dependency pass: when the list
  reloads and succeeds, the failure is gone; a focus, a blur or a submit do not
  touch it. For a rule, it is the next validation run, which a change, a blur, a
  dependency change or a submit all trigger. `reset()` and unmounting clear
  them all, and a pass that fails after a newer one has already replaced it
  records nothing.
- Rows of a repeatable list are not aggregated yet: `form.failures` and the
  form's `failed` flag only read the form's own fields.
- A behavior you write records one with `ctx.reportFailure(error, "my-source")`
  after catching what its own code threw. A hook that throws without catching is
  recorded by the engine, and also lands in `engineErrors` as a `hook-error`.
- Failures live in the snapshot, so a view can show "list unavailable, retry",
  and anything listening to the form or the register sees them — one place to
  forward to an error tracker.

A validator that crashes gets both: the blocking `unverified` issue in `errors`,
and the failure that says why.

## What a record contains

| Property | What it says |
|---|---|
| `scope` | where it happened: `"behavior"` or `"validator"` |
| `kind` | `"hook-error"` (your code threw) or `"guard-violation"` (an engine guard was violated) |
| `field` | the field it happened on |
| `rule` | the class name of the rule that failed (`constructor.name`) — validator records only. If the rule is wrapped in a `DebouncedValidator`, this is `"DebouncedValidator"`. A minifier may rename classes in a production build |
| `error` | the thrown value, untouched |
| `at` | when it was recorded (`Date.now()`) |

## Your code, or the way the API was used?

`kind` tells you where to look:

- **`hook-error`**: **your** code threw — a network failure, an unreadable
  response, a bug;
- **`guard-violation`**: the **engine** refused something — for example a
  behavior calling `mark("error")` with a word the engine reserves.

```ts
const misuses = form.engineErrors.filter((err) => err.kind === "guard-violation");
```

An engine refusal is an `EngineGuardError`, which is exported:
`err.error instanceof EngineGuardError` gives the same answer as `kind`.

:::caution Current classification
Reading a field with `ctx.watched()` without declaring it in `watch` is an API
misuse, but today it is recorded as a `hook-error` — except inside an array of
validators, where it is a `guard-violation`. Do not rely on `kind` alone to
find these.
:::

## A rule that crashes

```ts
import { IValidator, type ValidationReport } from "core-slz-form";

class Available extends IValidator<string> {
    protected async validate(value: string, report: ValidationReport) {
        const taken = await api.isTaken(value);   // the network fails here
        report.errorIf(taken, "Already taken");
    }
}
```

Two things happen, in two places:

- the field gets a blocking `"unverified"` issue — see
  [An interrupted pass is not a verdict](../model/interrupted-pass.md);
- `form.engineErrors` gets a record with `scope: "validator"` and
  `rule: "Available"`.

The first stops the form from being sent; the second tells you **why**. In an
array of validators, a member that crashes does not erase the issues of the
others: a refusal from a healthy rule is kept.

## A buffer you read, not an event

`engineErrors` is a property, not a subscription — there is no
`onEngineError`. An engine error is a crash the engine already recovered from:
a diagnostic record, not something to react to live.

- It is **outside the snapshot**: a new record does not notify `form.listen`
  and re-renders nothing. It exists on the form only, never on a field.
- It keeps the **50 most recent** records.
- `form.reset()` empties it; submitting does not, so an error raised during a
  submission is still there afterwards.
- Each read returns a **copy**, from oldest to newest.

:::note A validator used outside a form stays silent
`validator.handle(value)` called by hand, with no form around it, has nowhere
to record a failure: nothing is recorded anywhere.
:::
