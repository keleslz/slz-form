---
id: behavior-and-validator
title: Behavior or Validator?
sidebar_position: 2
description: A behavior reacts, a validator judges. What each one can do, the hooks a behavior receives, and how to choose.
---

# Behavior or Validator?

Everything you attach to a field is one of two things:

- a **behavior** reacts, it fills the value, loads options, sets `loading`,
  `locked`, `readonly` or `invisible`;
- a **validator** judges, it says whether the value is accepted. It is the
  **only** source of validity.

| | Validator | Behavior |
|---|---|---|
| Question it answers | "is this value acceptable?" | "what should happen when…?" |
| What it produces | issues: `message`, `severity`, `code` | flags on its own field |
| Writes the value | no | yes, **its own field's** value only |
| Effect on submission | direct: a blocking issue stops it | indirect: `submit()` waits for the end of its async work |

Simple rule: if the question is "**is it valid?**", write a validator.
If it is "**what should happen?**", write a behavior.

The goal behind this split: anything you would do with `useState` and
`useEffect` should be doable with a behavior or a validator, without
modifying the engine. `packages/form/test/parity.test.ts` checks such cases, cross-field validation, conditional `required`, server errors, loading
skeleton…, and never reaches for the `FormController` from inside one.

It is a goal, not a guarantee: some needs are still out of reach
that way. Leaving a field out of the payload from a rule, a row that reads
its parent form, a flag of your own for the whole form, reacting to any
change in a set of fields not known in advance all need
view code today. Being notified of engine errors at the moment they
happen is not possible at all yet, read `form.engineErrors`
when you have a reason to. See [One form, one graph](../guides/dependencies.md#one-form-one-graph)
and [On a field, not on the form](../guides/your-own-flags.md#on-a-field-not-on-the-form).

## Why validity is not shared

If a behavior could write validity, two sources could
disagree, and there is no good way to decide between them. Keeping a single
judge is what makes the flags reliable: `valid` means that a validator has
ruled, not that a component decided it.

So the validator gets what it needs to judge, never a way to write:

- **read access to other fields**: it declares them in `watch` and reads them
  with `ctx.watched(name)`;
- **a way to get re-run**: inside a validator subclass,
  `this.requestRevalidation()` re-runs it when its verdict can change while
  the value did not move, this is how `ExternalValidator` applies the
  server's errors.

| Need | How |
|---|---|
| Confirm a password, compare two dates | the validator declares `watch` and reads `ctx.watched(...)` |
| `required` only in some cases | the validator decides, with `validateWhenEmpty = true` |
| An error returned by the server | an `ExternalValidator`, next to your rules: `validator: [rules, serverIssues]` |
| Re-judge with no new keystroke | `this.requestRevalidation()` from the validator |
| A warning that does not block | `report.warn(...)` |
| Show a message in a toast rather than under the field | `report.error(message, { code })`, and the view routes on `code` |
| Lock a field as long as another one is not valid | `lockUntilValid({ watch })` |
| Invoice lines, dynamic lists | `form.array("lines")`, [a row is a form](a-row-is-a-form.md) |

Writing validators: [Validation](../guides/validate.md).

## Writing a behavior

A behavior is a plain object (or an instance of the `Behavior` base
class, tied to the field map, see [Prefill a field](../guides/prefill.md))
with optional **hooks**, functions the engine calls
at a moment of the field's life:

| Hook | Called when |
|---|---|
| `onMount(ctx)` | the field is mounted, and again on a `reset()` |
| `onChange(ctx, value)` | the field's value changed, by the user **or** by code (see the caution below) |
| `onFocus(ctx)` / `onBlur(ctx)` | the input gains or loses focus |
| `onSubmit(ctx)` | the form is being submitted |
| `onDependencyChanged(ctx, dependency)` | a field listed in `watch` changed, its value, by default ([details](../guides/dependencies.md)) |
| `onUnmount(ctx)` | the field is unmounted, this is the place to clean up; writes are ignored there |

A hook returns the flags the behavior wants on the field, a
`BehaviorState`, built from `ctx.state`, or a promise of such a
state, or nothing ("no change").

```ts
import type { IBehavior } from "core-slz-form";

const lockedWhileEmpty: IBehavior<string> = {
    onMount: (ctx) => (ctx.getValue() ? ctx.state.unlock() : ctx.state.lock()),
    onChange: (ctx, value) => (value ? ctx.state.unlock() : ctx.state.lock()),
};
```

`ctx` is what a hook receives:

| Member | What it is |
|---|---|
| `ctx.name` | the name of the field the behavior is attached to |
| `ctx.state` | the flags **this behavior** sets right now, as a `BehaviorState`. Its methods return a new state: `loading()`, `idle()`, `lock()`, `unlock()`, `readOnly()`, `writable()`, `hide()`, `show()`, `mark(word)`, `unmark(word)`, `clear()` |
| `ctx.push(state)` | publishes a state **right away**, before the hook returns, the way to show `loading` during an `await` |
| `ctx.getValue()` / `ctx.setValue(value)` | reads or writes this field's value. `setValue` does not mark the field touched |
| `ctx.clear()` | empties the value **and** makes the field untouched again, so that no "required" error appears for a clearing the user did not do |
| `ctx.setOptions(options)` | publishes the option list (select, radio…) |
| `ctx.watched(name)` | reads a field declared in `watch`: `value`, `errors`, `hasFlag(...)`. Throws an error for an undeclared name |
| `ctx.ui` | the field's merged flags, everything the behaviors and the validator say |
| `ctx.form` | a read of the form: `name`, `status`, `field(name)`, `values()` |
| `ctx.signal` | an `AbortSignal` aborted when the field unmounts, pass it to `fetch`, check it after each `await` |

:::caution `onChange` also fires on writes by code
`onChange` means "the value changed", not "the user typed". It
runs for `field.change()`, but also for `ctx.setValue()`, `ctx.clear()`
and `field.update({ value })`, so a prefill or a lookup triggers the
`onChange` of every behavior on the field, including the one that wrote. A
`lookup` without `watch`, which runs on changes to its own field, is
therefore run again after writing its result. The hook does not know where the
write comes from; the closest signal is `ctx.ui.hasFlag("touched")`, which says
whether the user has interacted with the field, at least once.
:::

:::caution `ctx.form` is a one-off read
`ctx.form.field(name)` and `ctx.form.values()` read any field without
checking `watch`, and nothing re-runs your hook when what you read
changes. Use `ctx.watched(name)` for anything you depend on; keep
`ctx.form` for one-off reads, such as the form's `name`.
:::

## Typed reads in hand-written code

`ctx.watched(name)` returns an untyped view: `value` is `unknown`. When you
write a behavior or a validator by hand, read through `behaviorsFor` instead.
It does not need a form instance, only the field
map, and its `watched(ctx, name)` returns the same view typed by the map, in
a behavior hook as in a validator's `validate(value, report, ctx)`:

```ts
const { watched } = behaviorsFor<CarFields>();

class PostcodeValidator extends IValidator<string> {
    override readonly watch: readonly FieldNameOf<CarFields>[] = ["country"];
    protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
        const country = watched(ctx, "country")?.value; // string | undefined
        report.errorIf(country === "FR" && !/^\d{5}$/.test(value), "Five digits");
    }
}
```

The name must still be in `watch`: `watched` keeps the guard of
`ctx.watched`.

## A behavior holds no field state

A behavior *returns* its flags; the field stores them. An instance can
carry **configuration**, a URL, a delay, but never the state of a
field. That is what lets you share one instance between several
fields. This sample uses the plain `prefill(fetcher)` function, which takes no
field name, the typed `prefill({ field, fetch })` from `behaviorsFor` is bound
to a single field:

```ts
import { prefill } from "core-slz-form";

const prefillFromProfile = prefill(fetchProfileDefault);

form.field("shipTo", { behaviors: [prefillFromProfile] });
form.field("billTo", { behaviors: [prefillFromProfile] });
```

A **validator** instance, on the other hand, holds its field's verdict: giving the
same instance to two fields throws an error when the second one is created. Create
one per field, only a member of an array of at least two validators can be
shared.

## A field reads its neighbors, it never writes to them

A field is the source of truth for itself and for nothing else. To
fill `city` from `postcode`, the behavior goes on `city` and watches
`postcode`, never the other way around. See
[Declared dependencies](../guides/dependencies.md).
