---
id: writing-a-behavior
title: Writing a behavior
sidebar_position: 3
description: A behavior is an object with optional hooks that the engine calls at a moment in the life of the field. Its only job is to say what state the field should be in.
---

# Writing a behavior

A **behavior** is an object with optional hooks, functions that the engine calls at a moment in the life of the field: `onMount`, `onChange`, `onFocus`, `onBlur`, `onSubmit`, `onDependencyChanged`, `onUnmount`. Each hook returns the flags the behavior wants on the field, a `BehaviorState` built from `ctx.state`, or nothing. It has one job: to say what state the field should be in. It never judges validity.

## Write a behavior

The shortest form is an `IBehavior` literal. Two hooks, one slice of flags:

```ts
import type { IBehavior } from "core-slz-form";

// locked while the field is empty
const lockedWhileEmpty: IBehavior<string> = {
    onMount: (ctx) => (ctx.getValue() ? ctx.state.unlock() : ctx.state.lock()),
    onChange: (ctx, value) => (value ? ctx.state.unlock() : ctx.state.lock()),
};

form.field("reference", { behaviors: [lockedWhileEmpty] });
```

To react to another field, `watch` declares it and `onDependencyChanged` receives its view:

```ts
import type { IBehavior } from "core-slz-form";

const lockWhileCountryInvalid: IBehavior<string> = {
    watch: [{ field: "country", on: ["value", "validity"] }],
    onMount: (ctx) => (ctx.watched("country")?.errors.length ? ctx.state.lock() : ctx.state.unlock()),
    onDependencyChanged: (ctx, dependency) =>
        dependency.errors.length > 0 ? ctx.state.lock() : ctx.state.unlock(),
};
```

An async hook publishes its intermediate states with `ctx.push`, because an `await` returns nothing. The `Behavior` class, bound to the map, also gives typed reads with `this.watched(ctx, name)`:

```ts
import { Behavior, type BehaviorContext, type BehaviorState } from "core-slz-form";
import type { AddressFields } from "./addressForm";
import { fetchProfileCountry } from "../api/addressApi";

class PrefillCountry extends Behavior<AddressFields, string> {
    override async onMount(ctx: BehaviorContext<string>): Promise<BehaviorState> {
        ctx.push(ctx.state.loading().lock());            // shown right away, before the await
        try {
            const country = await fetchProfileCountry();
            if (!ctx.signal.aborted) ctx.setValue(country); // the field may have been unmounted meanwhile
        } catch (error) {
            ctx.reportFailure(error);                     // recorded on the field, never an input error
        }
        return ctx.state.idle().unlock();
    }
}
```

What `ctx` gives to a hook: `state` and its methods `lock`, `unlock`, `readOnly`, `writable`, `hide`, `show`, `loading`, `idle`, `mark`, `unmark`; `getValue`, `setValue`, `clear`, `setOptions` to write its own field; `watched` to read the others; `push`, `signal`, `reportFailure`. The full table, hook by hook: [Behavior or Validator?](./behavior-and-validator.md#writing-a-behavior). The same need written three ways, from the class to the helper: [Prefill a field](../guides/prefill.md).

## Composing behaviors

A field carries as many behaviors as needed, helpers and hand-written ones mixed. Each one keeps **its slice** of flags: the field is `locked` as long as at least one says so, `loading` as long as at least one is working, and none can erase what another one has set.

```ts
form.field("city", {
    behaviors: [lockWithoutCountry, clearOnCountryChange, loadCityOptions, lockedWhileEmpty],
});
```

A behavior keeps no field state in its instance: the same instance sits on several fields, and on several forms. Your own words are added with `mark("word")` and read with `hasFlag("word")`: [Your own flags](../guides/your-own-flags.md).

## What a behavior does not do

- **It does not judge validity.** That is the validator, alone: [why validity is not shared](./behavior-and-validator.md#why-validity-is-not-shared).
- **It does not write to the other fields.** It reads them through `ctx.watched`, after declaring them in `watch`; the receiving field is the one that reacts.
- **It does not know the view.** No label, no color, no spinner: it sets flags, the view decides what to do with them.
- **It does not fail silently.** A `fetch` that fails is not an input error: it is recorded in `field.failures`, with the `failed` flag, and in `form.engineErrors` if nothing caught it: [Engine errors](../guides/engine-errors.md).

Reference: [`IBehavior`](/docs/reference/core-slz-form/interfaces/IBehavior), [`Behavior`](/docs/reference/core-slz-form/classes/Behavior), [`BehaviorContext`](/docs/reference/core-slz-form/interfaces/BehaviorContext), [`BehaviorState`](/docs/reference/core-slz-form/classes/BehaviorState).
