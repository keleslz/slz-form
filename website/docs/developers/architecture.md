---
id: architecture
title: Engine architecture
sidebar_position: 3
description: How core-slz-form is built, based on packages/form/src, for whoever changes the engine.
---

# Engine architecture

This page describes how `core-slz-form` is built, based on `packages/form/src`. It is for whoever changes the engine. To use it, start with [Getting started](../index.md).

## The pieces

| Piece | File | Role |
|---|---|---|
| [FormController](/docs/reference/core-slz-form/classes/FormController) | `src/form/FormController.ts` | Coordinates the fields of a form: it creates them with `field()`, propagates changes between them, publishes the form snapshot and runs the submission. |
| [FieldController](/docs/reference/core-slz-form/classes/FieldController) | `src/field/FieldController.ts` | Owns a field: its value, its interactions, the state slices of its behaviors and its validator. It is the single source of truth for this field. |
| [FieldArrayController](/docs/reference/core-slz-form/classes/FieldArrayController) | `src/array/FieldArrayController.ts` | A list of repeatable rows. Each row (`FieldArrayRow`) carries a stable id and a full `FormController`. |
| [FormRegister](/docs/reference/core-slz-form/classes/FormRegister) | `src/form/FormRegister.ts` | The only place that knows every form of the application, by name. |
| `DependencyGraph` | `src/form/DependencyGraph.ts` | The declared dependencies between fields, with the reverse index used to propagate. Refuses cycles. |
| [BehaviorState](/docs/reference/core-slz-form/classes/BehaviorState) | `src/state/BehaviorState.ts` | The state slice of a single behavior: an activity and markers. An immutable object, every mutator returns a new instance. |
| [IValidator](/docs/reference/core-slz-form/classes/IValidator) and its subclasses | `src/validator/` | The validity authority of a field. `DefaultValidator` is used when the field declares none, `CompositeValidator` aggregates an array of validators, `DebouncedValidator` delays the run, `ExternalValidator` carries issues that come from outside. |

Two smaller pieces complete the whole. `Lifecycle` (`src/lifecycle/Lifecycle.ts`) is the mount guard shared by `FormController` and `FieldController`, with three states: `idle`, `mounted`, `unmounted`. `FieldHost` (`src/field/FieldHost.ts`) is the narrow interface a field uses to talk to its form: `formView()`, `notifyFieldChanged()`, `reportEngineError()`. The field depends on this interface, not on `FormController`.

## The path of a change

Here is what happens when the view calls `field.change(value)`.

1. **Guard.** If the field is unmounted, nothing happens. A field that is not mounted yet accepts the value.
2. **Touched.** `change()` sets `touched = true`, then calls `assign(next)`. A write made by a behavior (`ctx.setValue`) also goes through `assign`, but without marking the field touched.
3. **Value.** `assign` compares with `Object.is`. An identical value stops there. Otherwise the value is written.
4. **Behaviors.** `runChange` calls `dispatch` for each behavior: the `onChange` hook receives the context and the new value. Each call opens a pass (see below). Then `commit()`.
5. **Validation.** `revalidate()` starts `runValidation()`. The field passes `required`, `requiredMessage` and `requiredTrue` to the validator through `setOptions`, clears the failures that came from the validator, increments its `validationRun`, then calls `validator.handle(value, ctx)`.
6. **Run token.** `IValidator.handle` increments its own `run` token. If a rule returns a promise, the validator goes to `loading` and waits. On return, if a newer run has started in the meantime, the result is ignored: a stale result never overwrites a fresher one. Otherwise the verdict is published, and the field, subscribed to the validator, calls `commit()`.
7. **Publication.** `commit()` builds a new `FieldSnapshot`. If it equals the current one (`equals`), nothing is published. Otherwise the field computes what moved, axis by axis: `value`, `validity` (the displayed flag or the fact of blocking) and `activity`. It replaces the snapshot, notifies its subscribers, then calls `host.notifyFieldChanged(name, changes)`.
8. **Form.** `FormController.notifyFieldChanged` republishes the form snapshot (its own `commit()`, which notifies its subscribers only if the snapshot changed). If no axis moved, it stops.
9. **Propagation.** Otherwise it puts the change in its queue, with a chain depth, and drains the queue. For each entry, `dispatch` reads `graph.observersOf(name)` and calls `notifyDependency(view, changes)` on each observer field.
10. **Observers.** In `FieldController.notifyDependency`, a behavior is woken up only if one of its `watch` entries targets this field with a trigger that moved (`value` by default). Its `onDependencyChanged` hook is then called. If the validator declares this field in its `watch` and the value moved, the observer field revalidates. Its own writes go back into the form queue.

A write made during propagation is pushed onto the queue instead of being lost. This is what lets a synchronous chain a → b → c run to the end.

## The dependency graph

The graph is registered when a field joins the form. `FormController.field()` creates the controller, attaches it, then calls `graph.register(name, controller.dependencies())`. If the registration throws, the field is removed from the form and the error goes up to the caller.

`FieldController.dependencies()` returns the union, without duplicates, of two lists: the names in the `watch` of each behavior, and the `watch` of the validator. A cross-field validation is therefore replayed when its dependency changes, like a behavior. Before that, the method refuses a `watch` declared with an empty `on`:

```text
[slz] Behavior on "<field>" watches "<name>" with an empty `on`: it would never fire. Remove `on` for the default.
```

`DependencyGraph.register` refuses two shapes:

- a field that watches itself: `[slz] Field "<field>" cannot watch itself.`
- a cycle: `[slz] Circular field dependency: a → b → a`. The path is built with `cycle.join(" → ")`. The registration is rolled back before throwing.

The cycle search (`findCycle`) tells the recursion stack apart from the nodes already explored. A diamond (a → b, a → c, b → d, c → d) is therefore accepted: `d` is simply reached by two paths.

`observersOf(name)` returns the fields to wake up when `name` has changed. A list is declared in `watch` like a field: its view has the array of its rows as value and the verdict of the whole as verdict.

Propagation is bounded by a chain depth, not by a volume. A hundred fields that watch the same country make a hundred calls for a single step. The bound is the constant `FormController.MAX_PROPAGATION_DEPTH`, which is 50. Beyond it, the loop throws:

```text
[slz] Propagation ne converge pas dans "<form>" après 50 maillons : un behavior écrit-il en boucle ?
```

The graph already forbids declared cycles. This bound catches oscillations, as the comment on the constant says. See also [Declared dependencies](../guides/dependencies.md).

## Behavior passes

Each call of a behavior hook is a **pass**. The code is in `FieldController.dispatch` and the private methods around it.

### Opening and closing

1. The pass is opened before the hook is called. It records the generation of the behavior, its reaction counter, the flags it adds (`added`) and whether it wants the wait (`wantsLoading`).
2. The context ([BehaviorContext](/docs/reference/core-slz-form/interfaces/BehaviorContext)) is built for this pass, then the hook is called inside `invoke`, which catches a synchronous exception.
3. If the hook returns a `BehaviorState`, it replaces the slice of the behavior. If it returns nothing, the previous slice is kept: the behavior has no opinion.
4. If the hook is synchronous, the pass closes right away. Exception: if it asked for the wait, it stays open, detached.
5. If the hook returns a promise, the pass stays open until it returns. On resolution, a returned `BehaviorState` replaces the slice. The pass closes, unless its last word is `ctx.state.loading()`: it then stays open to hold the wait.

### ctx.push and waiting

`ctx.push(state)` publishes an intermediate state outside the return value. It is the only way to show `loading` during a network call, since nothing is returned during the wait. The write is attributed to the pass that pushes.

The activity of a behavior is derived from its passes: it is `loading` if and only if one of its open passes wants the wait. A pass that returns `ctx.state.idle()` only says "I am done". It does not turn off the wait of another pass of the same behavior.

A pass whose promise rejects gives back what it added, and nothing else (`release`). What another pass set survives. Its error is routed to `form.engineErrors`, and recorded in the failures of the field unless a more recent reaction of the same source already replaced it. A synchronous hook that throws is routed the same way, but its pass closes without giving back what it had pushed.

### The signal and superseded passes

`ctx.signal` is the `AbortSignal` of the field. It is aborted on unmount, and replaced on each mount. A behavior must check it after each `await`.

A pass can also be superseded without the signal being aborted. Each behavior has a generation number. `reset()` increments it for all the behaviors of the field. `recover()`, called when the submission did not converge in time, increments it for the behaviors still in `loading` and gives back all their passes. In a superseded pass, `setValue`, `clear`, `setOptions` and `push` go silent, and a promise that settles drops its wait without writing anything. A rejection in a superseded pass is not recorded.

On unmount, the signal is aborted before `onUnmount` is called, so the writes there are silent. The slices go back to `BehaviorState.neutral` and the open passes are closed. See also [The interrupted pass](../model/interrupted-pass.md) and [Writing a behavior](../model/behavior-and-validator.md#writing-a-behavior).

## Merging flags

The displayed state of a field is a `UiState` (`src/state/UiState.ts`). It has two exclusive groups and a list of cumulative markers.

| Group | Values | Who decides it |
|---|---|---|
| Validity (exclusive) | `pristine`, `valid`, `error` | The validator alone. `pristine` as long as the field is not touched. During a revalidation, the last verdict is kept. |
| Activity (exclusive) | `idle`, `loading` | `loading` if a behavior or the validator is in flight. |
| Markers (cumulative) | `MARKER_FLAGS`: `locked`, `readonly`, `invisible`, `required`, `touched`, `focused`, `mounted`, `submitting`, `failed`, plus the application's own flags | The union of the markers of all behaviors and of those of the controller. A single `lock()` is enough to lock. |

A behavior emits availability (`BEHAVIOR_FLAGS`: `locked`, `readonly`, `invisible`) and its own flags. Everything else is reserved for the engine. `BehaviorState.RESERVED_FLAGS` is derived, never copied: `VALIDITY_FLAGS`, plus `ACTIVITY_FLAGS`, plus the `MARKER_FLAGS` that are not in `BEHAVIOR_FLAGS`. The reserved words are therefore `pristine`, `valid`, `error`, `idle`, `loading`, `required`, `touched`, `focused`, `mounted`, `submitting` and `failed`. `mark`, `unmark` and the `BehaviorState` constructor throw an `EngineGuardError` on a reserved word:

```text
[slz] `mark("error")` : "error" appartient au moteur. Un behavior émet la disponibilité (`lock`, `readOnly`, `hide`) et ses propres flags.
```

The merge happens in `FieldController.buildSnapshot`, which calls `UiState.merge(validity, slices, validatorInFlight, controllerMarkers)`:

- validity comes from `resolveValidity`, based on the validator status and on `touched`;
- activity is `loading` if the validator is in flight or if a slice is `loading`;
- markers are the union of the markers of the slices and of those of the controller (`ownMarkers`): `submitting` and `locked` during a submission, `locked` and `readonly` set by the view, `required`, `failed` if there is a failure, `touched`, `focused`, `mounted`.

At the form level, `FormSnapshot` aggregates the fields. The form is `valid` if no mounted and visible field has a blocking error, and if no list has one. The criterion is `errors`, not the `error` flag of the field: a prefilled and correct form is valid without being touched. `values` contains all mounted fields, hidden ones included. The vocabulary of the form is closed (`FormFlag`): `valid` / `error`, the status `idle` / `submitting` / `submitted`, and `loading`, `touched`, `failed`. See [The flags](../model/flags.md).

## Engine errors

The engine never logs. What it catches is stored in a buffer carried by the form and read through `form.engineErrors`. This buffer is outside the snapshot: it is not render state. `engineErrors` returns a copy, from oldest to newest.

Each entry is an `EngineError` (`src/error/EngineError.ts`):

```ts
export interface EngineError {
    readonly scope: "behavior" | "validator";
    readonly kind: "hook-error" | "guard-violation";
    readonly field: string;
    readonly rule?: string;
    readonly error: unknown;
    readonly at: number;
}
```

- `kind` is `guard-violation` when the error is an `EngineGuardError`, and `hook-error` otherwise. The classification is done by `instanceof` in `FieldController.engineErrorKind`.
- `rule` exists only for a validator: it is the class name of the rule that broke.

What is recorded:

- a behavior hook that throws, or whose promise rejects: `scope: "behavior"`;
- a validation rule that throws or rejects: `scope: "validator"`. A stale validation run is recorded here, but not in the failures of the field;
- the engine guards thrown as `EngineGuardError`: a reserved word passed to `mark`, `unmark` or `new BehaviorState`, and a member of `CompositeValidator` that reads a field missing from its `watch`.

The buffer keeps the 50 most recent entries: this is the constant `FormController.ENGINE_ERROR_CAP`. `reset()` empties it. Submission leaves it intact, so that an error raised while submitting stays readable afterwards.

A behavior or a rule that fails also leaves a `FieldFailure` on the field (`field.failures`, flag `failed`), outside the verdict. See [Engine errors](../guides/engine-errors.md).

## The invariants

The engine comments refer to numbered invariants. The full register, with the place where each one is held, is the section "Où chaque invariant est tenu" of [`docs/MODEL.md`](/conception/MODEL). Here are the ones the sources state, quoted as they are.

| Invariant | What the code says | File |
|---|---|---|
| 2 | “Immutable value object: every mutator returns a new instance. A Behavior can therefore never leak state between two Fields, and the FieldController stays the single source of truth (invariant 2).” | `src/state/BehaviorState.ts` |
| 5, 6, 20 | “un champ ne peut écrire que dans son propre état (invariants 5, 6, 20). Pour remplir B depuis A, c'est B qui observe A, jamais A qui pousse vers B.” | `src/util/lookup.ts` |
| 7, 23 | “Fields this behavior reacts to. Nothing else is readable through `ctx.watched()` (invariants 7, 23).” | `src/behavior/IBehavior.ts` |
| 8 | “Read-only on everything it does not own (invariant 8); the only writes it can perform target its own field (invariants 5, 6, 20).” | `src/behavior/BehaviorContext.ts` |
| 9 | “Global read access to the form (invariant 9).” | `src/form/FormView.ts` |
| 10, 11, 22 | “Deliberately has no `subscribe`: reading the form from a behavior must never open a form-wide subscription, otherwise every field would re-render on any change (invariants 10, 11, 22).” | `src/form/FormView.ts` |
| 13 | “Autorité de validité pour un champ (invariant 13).” and “Les behaviors ne décident jamais de la validité ; ils y réagissent.” | `src/validator/IValidator.ts` |
| 13, 16 | “Always a validator: validity then has exactly one source, with no "is there one?" branch anywhere (invariants 13, 16).” | `src/field/FieldController.ts` |
| 14 | “Orchestrates the reactions of one field (invariant 14).” | `src/behavior/IBehavior.ts` |
| 17 | “Configuration is a single object; everything beyond `name` is optional (invariant 17).” | `src/field/FieldController.ts` |
| 22 | “That reference stability is what `useSyncExternalStore` requires, and what keeps a change on one field from re-rendering the others (invariant 22).” | `src/field/FieldSnapshot.ts` |
| 24 | “Cross-field reactivity, extracted out of the FormController so it does not grow into a God Object (invariant 24).” | `src/form/DependencyGraph.ts` |
| 25 | “Mount guard shared by FormController and FieldController”, with the words “composition over duplication” and the reference to invariant 25. | `src/lifecycle/Lifecycle.ts` |
| 29 | “Un champ masqué en sort : il ne doit pas condamner la soumission (invariant 29, côté validité).” | `src/form/FormSnapshot.ts` |
| 32 | “Aucun booléen d'état (invariant 32) : un besoin de `isX` signale un flag manquant.” | `src/field/FieldSnapshot.ts` |
| 33 | “Les groupes exclusifs restent clos (invariant 33).” | `src/state/BehaviorState.ts` |
| 38 | “Le moteur ne loggue jamais (invariant 38)” | `src/error/EngineError.ts` |
| 40 | “Une failure vit dans le snapshot du champ, allume le flag `failed`, et ne pèse jamais sur le verdict (invariant 40, arbitrage 44).” | `src/error/FieldFailure.ts` |

The quoted text leaves out the Markdown emphasis marks of the comments. A change that touches one of these points must keep the invariant, or reopen it in [`docs/MODEL.md`](/conception/MODEL).
