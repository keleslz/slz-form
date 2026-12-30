---
id: dependencies
title: Declared dependencies
sidebar_position: 4
description: When a field must react to another one, the behavior or the validator lists that other field in watch.
---

# Declared dependencies

When a field must react to another one, reload its options when `brand`
changes, lock until `postcode` is valid, the behavior or the
validator lists that other field in `watch`. The engine then calls it again every
time the watched field changes.

```ts
import { behaviorsFor } from "core-slz-form";

const { lockUntilValid } = behaviorsFor(form);

form.field("city", { behaviors: [lockUntilValid({ watch: ["postcode"] })] });
```

The engine builds the graph of who watches whom when each field is created.
A **cycle** (`a` watches `b`, `b` watches `a`) or a field that watches
itself is **rejected right away**, `form.field()` throws an error, instead
of being found later as an infinite loop.

## The receiving side does the work

A field can read the others; it can **never** write to one. To clear
`region` when `country` changes, the behavior goes on `region` and watches
`country`:

```ts
import type { IBehavior } from "core-slz-form";

const clearWhenCountryChanges: IBehavior<string> = {
    watch: ["country"],
    onDependencyChanged: (ctx) => ctx.clear(),
};

form.field("region", { behaviors: [clearWhenCountryChanges] });
```

If several fields must react to the same field, each one declares its own
behavior. That is what keeps the graph predictable: if a field could write
to its neighbors, the order in which behaviors run would become visible, and two
behaviors could overwrite each other without either one being wrong.

## What wakes a behavior up

A bare name wakes the behavior up when the **value** of the watched field changes:

```ts
{ watch: ["postcode"] }                                   // same as on: ["value"]
```

This is the default setting, and it is on purpose: touching or re-validating `postcode` does not replay
the network calls of the behaviors that watch it. To react to something else,
name it:

```ts
{ watch: [{ field: "postcode", on: ["value"] }] }      // the value changed (default)
{ watch: [{ field: "postcode", on: ["validity"] }] }   // its verdict or displayed validity changed
{ watch: [{ field: "postcode", on: ["activity"] }] }   // it went loading / idle
```

`onDependencyChanged(ctx, dependency)` then receives a **read-only** view
of the watched field, `dependency.name`, `dependency.value`,
`dependency.errors`, `dependency.hasFlag(...)`:

```ts
const lockWhileCountryInvalid: IBehavior<string> = {
    watch: [{ field: "country", on: ["value", "validity"] }],
    onMount: (ctx) => (ctx.watched("country")?.errors.length ? ctx.state.lock() : ctx.state.unlock()),
    onDependencyChanged: (ctx, dependency) =>
        dependency.errors.length > 0 ? ctx.state.lock() : ctx.state.unlock(),
};
```

`onMount` sets the starting state; with `onDependencyChanged` alone, the field
would stay unlocked until `country` first changes.

The `watch` of a validator is a plain list of names: the rule runs again
when the **value** of one of those fields changes.

A list declared with `FieldArray` is watched like a field. Its **value** is the
array of the values of its rows, which changes when the value of a row changes
or when a row is added, moved or removed. Its **validity** is the verdict of all
its rows (`valid` or `error`, never `pristine`), and its **activity** is
`loading` while a row is busy: `on: ["validity"]` and `on: ["activity"]` fire
when they change. Rows are validated again when the form is submitted: when the
validation of a row is asynchronous, a watcher of the list's activity also fires
during `submit()`.

## Reading a watched field

Inside a hook or a rule, read a declared field with `ctx.watched(name)`. It
returns the same read-only view, or `null` if that field does not exist yet.

```ts
ctx.watched("postcode")   // ✓ declared
ctx.watched("city")       // ✗ throws: reads "city" without declaring it in `watch`
```

The error is immediate and names the field. How it is recorded
today depends on where it happens (see [Engine errors](engine-errors.md)):

- in a behavior hook: in `form.engineErrors`, as a `hook-error`;
- in a validator that is part of an array of at least two: as a
  `guard-violation`, and the field gets the blocking issue `"unverified"`
  (or the refusal of another member);
- in any other validator: it is a rule that throws, synchronous or `async`.
  The field gets `"unverified"` (or the refusal of another rule), and the
  record has `scope: "validator"`, `kind: "hook-error"` and the name of the
  rule, see [An interrupted pass](../model/interrupted-pass.md).

:::caution `ctx.form` is not checked
`ctx.form.field(name)` and `ctx.form.values()` can read **any**
field, without `watch` and without an error, and nothing calls your code again when what
you read changes. Reading a dependency this way gives a result that
silently goes stale. Use `ctx.watched()` for everything you depend on.
:::

## One form, one graph

`watch` only sees the fields of the same form. A field of another
form, or, inside a [row](../model/a-row-is-a-form.md), a field of the
parent form, cannot be watched.

Current limit: a synchronous chain of more than 50 links
(`a` → `b` → `c` → …) is cut. When a `change()` from your code started it,
the error is thrown out of that call and is not recorded in
`form.engineErrors`; when the write of an asynchronous behavior started it, it is
recorded as a `hook-error` of that behavior.
