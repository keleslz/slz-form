---
id: validate
title: Validation
sidebar_position: 2
description: A validator judges a value, and it is the only source of validity for its field.
---

# Validation

A validator **judges** a value: it is the only source of validity for its
field. You extend `IValidator<T>`, where `T` is the type of the value, and you
report issues through `report`. The same contract covers text, numbers, booleans, option lists, files and dates: each validator judges its own type.

## A rule

```ts
import { IValidator, type ValidationReport } from "core-slz-form";

class EmailValidator extends IValidator<string> {
    protected validate(value: string, report: ValidationReport) {
        report.errorIf(!value.includes("@"), "Invalid email address");
    }
}

form.field("email", { required: true, validator: new EmailValidator() });
```

The rule runs every time the value changes, on `change()`, on a value written
by a behavior, when the field mounts, and again when the user leaves the field
and on submission.

A rule can be `async`: return a promise, and the field carries `loading` until
it settles. Pass `ctx.signal` (the third argument) to `fetch`, so a request is
cancelled when the field unmounts. If the value changes during the wait, the outdated pass is stale: its response writes no verdict and no flag, only the last one counts.

:::caution One validator instance for one field
A validator instance holds the verdict of its field. Passing the same instance
as the `validator` of two fields throws an error when the second one is created.
Create one per field. (A member of an array of two or more validators can be
shared: the array holds the verdict.)
:::

## Empty values and `required`

Rules **do not run on an empty value**: `undefined`, `null`, a blank string, an
empty array. Whether an empty field is acceptable or not is what `required`
says:

| Field option | Effect |
|---|---|
| `required: true` | an empty value gets a blocking issue, `code: "required"`, message `"This field is required"` |
| `requiredMessage: "…"` | replaces that message |
| `requiredTrue: true` | with `required: true`, also treats `false` as empty, for a checkbox that must be ticked. On its own, it only stops the rules from running on `false`; use it with `required: true` |

A rule that decides **itself** whether the field is required ("required if
the account is a business account") must run on empty values: declare
`readonly validateWhenEmpty = true`, and the value it receives can then be
`undefined`.

## Issues: severity and code

```ts
report.error("Expected format: CUST-42-9013", { code: "format" });
report.warn("This postcode looks unusual", { code: "unusual" });
report.errorIf(condition, "message", { code: "…" });
report.warnIf(condition, "message", { code: "…" });
```

- An **error** blocks submission. A **warning** does not.
- The `code` is for **you**: show the message under the field, in a toast or
  nowhere, translate it… The engine carries `severity` and `code`, and never
  decides how they are displayed.

On the field, read them as data:

| Read | Gives |
|---|---|
| `snapshot.errors` | the blocking messages only |
| `snapshot.error` | the first blocking message, or `undefined` |
| `snapshot.warnings` | the non-blocking messages |
| `snapshot.issues` | every issue, with `message`, `severity` and `code` |

`form.snapshot.errors` gives the blocking messages of every mounted and
visible field, keyed by field name, and, for each list that has a blocking
issue, the messages of its rows under the name of the list.

The engine writes two messages itself: `"This field is required"`
(`code: "required"`, replaceable with `requiredMessage`) and
`"Validation unavailable"` (`code: "unverified"`, see
[An interrupted pass](../model/interrupted-pass.md)). To translate them,
route on `code`.

## Reading another field

Declare in `watch` the fields the rule reads; the rule runs again when
**their value** changes.

```ts
import { IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";

class SameAsPassword extends IValidator<string> {
    readonly watch = ["password"];
    protected validate(value: string, report: ValidationReport, ctx: ValidationContext) {
        report.errorIf(value !== ctx.watched("password")?.value, "Does not match");
    }
}
```

Tie the rule to the field map and the read comes back typed:
`Validator<Fields, string>` only accepts names from the map in `watch`, and
`this.watched(ctx, name)` returns the watched field with the type of its value,
the same way `Behavior<Fields, T>` does for a hand-written behavior.

```ts
import { Validator, type ValidationContext, type ValidationReport } from "core-slz-form";

type SignupFields = { password: string; confirm: string };

class SameAsPassword extends Validator<SignupFields, string> {
    override readonly watch = ["password"] as const;
    protected validate(value: string, report: ValidationReport, ctx: ValidationContext) {
        report.errorIf(value !== this.watched(ctx, "password")?.value, "Does not match");
    }
}
```

`ctx.watched(name)` **throws an error** for a name not listed in `watch`. The
engine catches that error, so nothing crashes: the field gets an
`"unverified"` issue (or the refusal of another rule), and the error is recorded
in `form.engineErrors`, easy to miss if you never read it. See
[Reading a watched field](dependencies.md#reading-a-watched-field).

:::caution Use `ctx.watched()`, not `ctx.form.field()`
`ctx.form.field(name)` and `ctx.form.values()` also read other fields, but
nothing checks them against `watch` and nothing runs the rule again when they
change: the verdict silently goes stale. Read what you depend on
with `ctx.watched()`.
:::

A cross-field rule shows its error on the field that carries it, and only
once that field is touched. If `confirm` already holds a value but has not been
touched when a change to `password` makes it wrong, the verdict of the form
turns to `error` while `confirm` shows nothing, until the user reaches it, or
submits. Put the rule on the field filled in last, or display
`form.snapshot.errors`.

## Several validators on one field

Pass an array. Each validator keeps its own rules, and their issues add
up:

```ts
import { ExternalValidator } from "core-slz-form";

const serverIssues = new ExternalValidator<string>();

form.field("email", { validator: [new EmailValidator(), serverIssues] });

// after the server answered 422
serverIssues.set([{ message: "Already taken", severity: "error", code: "taken" }]);
```

`ExternalValidator` carries issues that come from outside, typically a
server response. `set()` applies them right away, even if the value has not
changed; they are **cleared as soon as the value changes**, because a server
error is about what was sent, not about what the user is now fixing.
`clear()` removes them by hand.

Only `severity: "error"` blocks. If your server uses other words, map them
to `"error"` or `"warning"` before you call `set()`.

## Waiting before validating

```ts
import { DebouncedValidator } from "core-slz-form";

new DebouncedValidator(new UsernameValidator(), 400);
```

`UsernameValidator` stands for any of your rules, typically a rule that asks
the server whether the name is free. `DebouncedValidator` waits until the user
has stopped typing for 400 ms before it runs the rule it wraps. The field is
`loading` from the first keystroke. Leaving the field or submitting runs the
waiting rule right away: a form submitted within the 400 ms is never judged on
a stale verdict. `required` is not delayed.

:::tip Two kinds of delay
`DebouncedValidator` delays a validator, which **judges** a value. The
`debounce` option of `lookup` and `loadOptions` delays a behavior, which
**writes** a value or options. One does not replace the other.
:::

## When a rule crashes

When a rule throws an error, the validation pass is interrupted. This holds
for a synchronous or `async` rule (a rejected promise), alone or in an array of
validators. The field then gets the blocking `"unverified"` issue (message:
`"Validation unavailable"`), or the refusal another rule already gave in the
pass. It gets neither `valid` nor the previous verdict. The failure is recorded
in `form.engineErrors`, with `scope: "validator"` and the name of the rule. To
let the value through when a check is unavailable, see
[An interrupted pass is not a verdict](../model/interrupted-pass.md).
