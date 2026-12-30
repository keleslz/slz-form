---
id: the-problem
title: The problem
sidebar_position: 1
description: Every project runs into the same state plumbing that a form demands, and it is hard to keep the codebase healthy when that plumbing grows.
---

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

# The problem

Even if you know how to organize your code, write generic components and isolate business rules, every project runs into the same **state plumbing** problems that a form demands, and it is hard to keep the codebase healthy when this plumbing grows with each change to the form's specs. A select whose options depend on another field, written in React, already gives this (depending on how you implement it):

<Tabs>
  <TabItem value="hooks" label="Plain hooks" default>

```tsx
import { useEffect, useState } from "react";
import { BRANDS, fetchModels, validateModel, type Option } from "./api";
import { Spinner } from "./Spinner";

export function VehicleFields({ submitting }: { submitting: boolean }) {
    const [brand, setBrand] = useState("");
    const [model, setModel] = useState("");
    const [touched, setTouched] = useState(false);
    const [options, setOptions] = useState<Option[]>([]);
    const [loading, setLoading] = useState(false);
    const error = touched ? validateModel(model) : undefined;

    useEffect(() => {
        if (!brand) {
            setOptions([]);
            return;
        }
        let stale = false;
        setLoading(true);
        fetchModels(brand)
            .then((found) => { if (!stale) setOptions(found); })
            .catch(() => { if (!stale) setOptions([]); })
            .finally(() => { if (!stale) setLoading(false); });
        return () => { stale = true; };
    }, [brand]);

    const pickBrand = (next: string) => {
        setBrand(next);
        setModel("");
        setTouched(false);
    };

    return (
        <>
            <select value={brand} disabled={submitting} onChange={(e) => pickBrand(e.target.value)}>
                <option value="">Select</option>
                {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select
                value={model}
                disabled={loading || submitting || !brand}
                onChange={(e) => setModel(e.target.value)}
                onBlur={() => setTouched(true)}
            >
                <option value="">Select</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {loading && <Spinner />}
            {error && <p className="error">{error}</p>}
        </>
    );
}
```

  </TabItem>
  <TabItem value="reducer" label="useReducer">

```tsx
import { useEffect, useReducer } from "react";
import { BRANDS, fetchModels, validateModel, type Option } from "./api";
import { Spinner } from "./Spinner";

type State = { brand: string; model: string; touched: boolean; options: Option[]; loading: boolean };
type Action =
    | { type: "brandPicked"; brand: string }
    | { type: "modelPicked"; model: string }
    | { type: "modelBlurred" }
    | { type: "optionsLoaded"; options: Option[] }
    | { type: "loadFailed" };

const initial: State = { brand: "", model: "", touched: false, options: [], loading: false };

function reducer(state: State, action: Action): State {
    switch (action.type) {
        case "brandPicked":
            return { ...state, brand: action.brand, model: "", touched: false, options: [], loading: action.brand !== "" };
        case "modelPicked":
            return { ...state, model: action.model };
        case "modelBlurred":
            return { ...state, touched: true };
        case "optionsLoaded":
            return { ...state, options: action.options, loading: false };
        case "loadFailed":
            return { ...state, options: [], loading: false };
    }
}

export function VehicleFields({ submitting }: { submitting: boolean }) {
    const [state, dispatch] = useReducer(reducer, initial);
    const error = state.touched ? validateModel(state.model) : undefined;

    useEffect(() => {
        if (!state.brand) {
            return;
        }
        let stale = false;
        fetchModels(state.brand)
            .then((options) => { if (!stale) dispatch({ type: "optionsLoaded", options }); })
            .catch(() => { if (!stale) dispatch({ type: "loadFailed" }); });
        return () => { stale = true; };
    }, [state.brand]);

    return (
        <>
            <select value={state.brand} disabled={submitting} onChange={(e) => dispatch({ type: "brandPicked", brand: e.target.value })}>
                <option value="">Select</option>
                {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select
                value={state.model}
                disabled={state.loading || submitting || !state.brand}
                onChange={(e) => dispatch({ type: "modelPicked", model: e.target.value })}
                onBlur={() => dispatch({ type: "modelBlurred" })}
            >
                <option value="">Select</option>
                {state.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {state.loading && <Spinner />}
            {error && <p className="error">{error}</p>}
        </>
    );
}
```

  </TabItem>
  <TabItem value="query" label="TanStack Query">

```tsx
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BRANDS, fetchModels, validateModel } from "./api";
import { Spinner } from "./Spinner";

export function VehicleFields({ submitting }: { submitting: boolean }) {
    const [brand, setBrand] = useState("");
    const [model, setModel] = useState("");
    const [touched, setTouched] = useState(false);
    const error = touched ? validateModel(model) : undefined;

    const models = useQuery({
        queryKey: ["models", brand],
        queryFn: () => fetchModels(brand),
        enabled: brand !== "",
    });
    const options = models.data ?? [];

    const pickBrand = (next: string) => {
        setBrand(next);
        setModel("");
        setTouched(false);
    };

    return (
        <>
            <select value={brand} disabled={submitting} onChange={(e) => pickBrand(e.target.value)}>
                <option value="">Select</option>
                {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select
                value={model}
                disabled={models.isFetching || submitting || !brand}
                onChange={(e) => setModel(e.target.value)}
                onBlur={() => setTouched(true)}
            >
                <option value="">Select</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {models.isFetching && <Spinner />}
            {models.isError && <p className="error">Models could not be loaded</p>}
            {error && <p className="error">{error}</p>}
        </>
    );
}
```

  </TabItem>
  <TabItem value="custom" label="Custom hook">

```tsx
import { useEffect, useState } from "react";
import { BRANDS, fetchModels, validateModel } from "./api";
import { Spinner } from "./Spinner";

function useDependentOptions<T>(key: string, load: (key: string) => Promise<T[]>) {
    const [options, setOptions] = useState<T[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (!key) {
            setOptions([]);
            return;
        }
        let stale = false;
        setLoading(true);
        load(key)
            .then((found) => { if (!stale) setOptions(found); })
            .catch(() => { if (!stale) setOptions([]); })
            .finally(() => { if (!stale) setLoading(false); });
        return () => { stale = true; };
    }, [key, load]);

    return { options, loading };
}

export function VehicleFields({ submitting }: { submitting: boolean }) {
    const [brand, setBrand] = useState("");
    const [model, setModel] = useState("");
    const [touched, setTouched] = useState(false);
    const { options, loading } = useDependentOptions(brand, fetchModels);
    const error = touched ? validateModel(model) : undefined;

    const pickBrand = (next: string) => {
        setBrand(next);
        setModel("");
        setTouched(false);
    };

    return (
        <>
            <select value={brand} disabled={submitting} onChange={(e) => pickBrand(e.target.value)}>
                <option value="">Select</option>
                {BRANDS.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select
                value={model}
                disabled={loading || submitting || !brand}
                onChange={(e) => setModel(e.target.value)}
                onBlur={() => setTouched(true)}
            >
                <option value="">Select</option>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {loading && <Spinner />}
            {error && <p className="error">{error}</p>}
        </>
    );
}
```

  </TabItem>
</Tabs>

Four ways of writing it that work and leave you in charge of:

- **Declaring the dependency graph by hand.** The reactive dependencies between fields are defined manually in `useEffect` arrays. By the tenth field, the order in which states resolve and the loops get discovered one day by chance, and by then nobody dares to touch them.
- **Async gets out of hand.** A response that arrives after the next one, a call that keeps running after unmount, a submit during a load: each case is handled by hand, a `stale` variable in each effect to throw away the response of an outdated call, as in the tabs above, or a query library to do it for you, and the case you forget ends up as a bug.
- **States are rebuilt from booleans.** `disabled={loading || submitting || !brand}` comes back, slightly different, in every field. Nothing prevents a spinner on a field in error, and forgetting to reset `touched` when the brand changes shows "required" on a select you just cleared: impossible states can be written.
- **Validity has no authority.** The schema, the effect, the server response and the component can all touch it, and when two sources contradict each other, nobody settles it.
- **Re-renders spread.** Lifting the value to the parent for the submit button re-renders every other field on each keystroke.
- **The logic is stuck in the framework.** A change of framework forces you to rewrite all the form logic, rules, reactions, loads, and to test it again, since it lives in the framework's components.

The engine's promise: the **twentieth field costs as much as the first**, and the cases that hurt, a race between two responses, cross dependencies, a submit during a load, are already handled, once, in the engine. [The home page](/) simulates 20 days of business rule changes on a form.

## The same field, with the engine

The reaction is declared once, in the module that declares the form. `loadOptions` is one of the ready-made [behaviors](../model/behavior-and-validator.md#writing-a-behavior); this typed form of it comes from `const { loadOptions } = behaviorsFor(form)`, see [First form](first-form.md#the-ready-made-behaviors):

```ts
const modelOptions = loadOptions({
    field: "model",
    watch: ["brand"],
    fetch: ({ brand }) => fetchModels(brand),   // brand: string | undefined, no cast
});
```

The view only says which field it renders and what is attached to it (`SelectField` is a component from the demo, not from slz-form):

```tsx
<SelectField name="model" label="Model" required behaviors={[modelOptions]} />
```

No more `useState`, no more `useEffect`, no more hand-wired spinner, no more `disabled` built from three booleans. While the options load, the field carries `loading` and `locked`; when `brand` changes, the selection is cleared and the list reloads.

## What the engine guarantees

**Dependencies are declared:** a field states explicitly, through a behavior or a validator, which fields it subscribes to in order to listen to their state changes. To go further, [declared dependencies](../guides/dependencies.md).

**Async is kept under control:** when a network call is overtaken by a more recent one, its response is ignored. When a field leaves the screen, its pending call is cancelled. When you submit, the engine waits for the pending calls to finish before it answers. To go further, [an interrupted pass is not a verdict](../model/interrupted-pass.md) and [submitting a form](../guides/submit.md).

**Validity has a single source:** only the validator of a field decides whether its value is accepted. A behavior can lock, hide or fill a field, it cannot declare it valid or invalid. To go further, [validation](../guides/validate.md).

**Impossible states cannot be written:** a field cannot be both `valid` and `error`, nor `idle` and `loading`, setting one removes the other. Flags such as `locked` or `invisible` add up when several behaviors set them, and none erases the one set by another. To go further, [the flags](../model/flags.md).

**A field that changes does not re-render the others:** each field component subscribes to its own field only, typing in a field redraws only that field. A component that needs the whole form, like the submit button, subscribes to it explicitly. To go further, [the hooks](../react/hooks.md) and [subscribing to the changes of a field or of the form](../guides/without-a-framework.md#subscribing).

**Everything is typed from one declaration:** you declare once what each field holds. After that, a misspelled field name or a value of the wrong type is a compile error, in behaviors as in components. To go further, [first form](first-form.md).

**Written once, for every framework:** the rules and the behaviors do not depend on any framework or library. The same code works with React today, Angular or Vue tomorrow, and can be tested in Node without a browser. To go further, [without a framework](../guides/without-a-framework.md).
