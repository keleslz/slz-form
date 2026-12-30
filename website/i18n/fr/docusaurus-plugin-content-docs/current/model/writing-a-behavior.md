---
id: writing-a-behavior
title: Écrire un behavior
sidebar_position: 3
description: "Un behavior est un objet avec des hooks facultatifs que le moteur appelle à un moment de la vie du champ. Son rôle est unique : indiquer l'état attendu du champ."
---

# Écrire un behavior

Un **behavior** est un objet avec des hooks facultatifs, des fonctions que le moteur appelle à un moment de la vie du champ : `onMount`, `onChange`, `onFocus`, `onBlur`, `onSubmit`, `onDependencyChanged`, `onUnmount`. Chaque hook rend les flags que le behavior veut sur le champ, un `BehaviorState` construit depuis `ctx.state`, ou rien. Son rôle est unique : indiquer l'état attendu du champ. Il ne juge jamais la validité.

## Rédiger un behavior {#write-a-behavior}

La forme la plus courte est un littéral `IBehavior`. Deux hooks, une tranche de flags :

```ts
import type { IBehavior } from "core-slz-form";

// locked while the field is empty
const lockedWhileEmpty: IBehavior<string> = {
    onMount: (ctx) => (ctx.getValue() ? ctx.state.unlock() : ctx.state.lock()),
    onChange: (ctx, value) => (value ? ctx.state.unlock() : ctx.state.lock()),
};

form.field("reference", { behaviors: [lockedWhileEmpty] });
```

Pour réagir à un autre champ, `watch` le déclare et `onDependencyChanged` reçoit sa vue :

```ts
import type { IBehavior } from "core-slz-form";

const lockWhileCountryInvalid: IBehavior<string> = {
    watch: [{ field: "country", on: ["value", "validity"] }],
    onMount: (ctx) => (ctx.watched("country")?.errors.length ? ctx.state.lock() : ctx.state.unlock()),
    onDependencyChanged: (ctx, dependency) =>
        dependency.errors.length > 0 ? ctx.state.lock() : ctx.state.unlock(),
};
```

Un hook asynchrone publie ses états intermédiaires avec `ctx.push`, parce qu'un `await` ne rend rien. La classe `Behavior`, liée à la map, donne en plus des lectures typées avec `this.watched(ctx, name)` :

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

Ce que `ctx` donne à un hook : `state` et ses méthodes `lock`, `unlock`, `readOnly`, `writable`, `hide`, `show`, `loading`, `idle`, `mark`, `unmark` ; `getValue`, `setValue`, `clear`, `setOptions` pour écrire son propre champ ; `watched` pour lire les autres ; `push`, `signal`, `reportFailure`. Le tableau complet, hook par hook : [Behavior ou Validator ?](./behavior-and-validator.md#writing-a-behavior). Le même besoin écrit de trois façons, de la classe au helper : [Préremplir un champ](../guides/prefill.md).

## Composer des behaviors {#composing-behaviors}

Un champ porte autant de behaviors qu'il faut, helpers et écrits à la main mélangés. Chacun garde **sa tranche** de flags : le champ est `locked` tant qu'un seul le dit, `loading` tant qu'un seul travaille, et aucun ne peut effacer ce qu'un autre a posé.

```ts
form.field("city", {
    behaviors: [lockWithoutCountry, clearOnCountryChange, loadCityOptions, lockedWhileEmpty],
});
```

Un behavior ne garde aucun état de champ dans son instance : la même instance se pose sur plusieurs champs, et sur plusieurs formulaires. Vos propres mots s'ajoutent avec `mark("word")` et se lisent avec `hasFlag("word")` : [Vos propres flags](../guides/your-own-flags.md).

## Ce qu'un behavior ne fait pas {#what-a-behavior-does-not-do}

- **Il ne juge pas la validité.** C'est le validator, seul : [pourquoi la validité n'est pas partagée](./behavior-and-validator.md#pourquoi-la-validité-nest-pas-partagée).
- **Il n'écrit pas les autres champs.** Il les lit par `ctx.watched`, après les avoir déclarés dans `watch` ; c'est le champ qui reçoit qui réagit.
- **Il ne connaît pas la vue.** Ni libellé, ni couleur, ni spinner : il pose des flags, la vue décide quoi en faire.
- **Il ne se trompe pas en silence.** Un `fetch` qui échoue n'est pas une erreur de saisie : il est enregistré dans `field.failures`, avec le flag `failed`, et dans `form.engineErrors` s'il n'a pas été rattrapé : [Les erreurs du moteur](../guides/engine-errors.md).

Référence : [`IBehavior`](/docs/reference/core-slz-form/interfaces/IBehavior), [`Behavior`](/docs/reference/core-slz-form/classes/Behavior), [`BehaviorContext`](/docs/reference/core-slz-form/interfaces/BehaviorContext), [`BehaviorState`](/docs/reference/core-slz-form/classes/BehaviorState).
