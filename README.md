# slz-form

From the simplest forms to the most complex: a framework-agnostic TypeScript form engine, with a React adapter.

[Documentation](https://keleslz.github.io/slz-form/docs) · [Get started](https://keleslz.github.io/slz-form/docs/getting-started/first-form) · [Live demo](https://keleslz.github.io/slz-form/) · [API reference](https://keleslz.github.io/slz-form/docs/reference/core-slz-form)

**With React alone, react-hook-form, Formik…**
```mermaid
flowchart LR
    I["Input"] -->|"① onChange"| S[("② component<br/>or library state")]
    S -->|"③"| V{"validation<br/>schema / fn"}
    V -->|"④"| B["booleans<br/>errors · touched · isDirty · loading…"]
    B -->|"⑤ disabled = loading #124;#124; submitting #124;#124; !brand<br/>recomposed in every component"| I
    E["⑥ useEffect / watch<br/>relations between fields"] --> S
    E -. "⑦ replayed on every render" .-> B
    style E fill:#fee2e2,stroke:#ef4444
    style B fill:#fee2e2,stroke:#ef4444
```

Reading: ① the user types; ② the component or the library stores the value; ③ a schema or a function validates; ④ booleans come out; ⑤ each component recomposes them into `disabled`, `hidden`, `showError`; ⑥ relations between fields live apart, in effects; ⑦ and everything is replayed on every render.

**With slz-form**
```mermaid
flowchart LR
    I["Input"] -->|"① change · focus · blur"| F["② FieldController"]
    subgraph Engine["core-slz-form — the engine"]
        F -->|"③"| VA["Validator<br/>judges the value<br/>single source of validity"]
        F -->|"④"| BE["Behaviors<br/>react to the fields they watch<br/>lock · hide · load"]
        VA -->|"⑤"| FL[("flags<br/>valid · error · locked · loading · invisible…")]
        BE -->|"⑤"| FL
    end
    FL -->|"⑥ hasFlag · hasAny · data"| I
    style Engine fill:#ecfeff,stroke:#0284c7
    style FL fill:#dcfce7,stroke:#16a34a
```

Reading: ① the user types, the component forwards the gesture; ② the field's controller receives it; ③ the validator judges the value, and only it; ④ the behaviors react, to that value and to the fields they watch; ⑤ both set flags; ⑥ the view reads the flags and the data, and redraws. Nothing to recompose, nothing to replay: a relation between fields is declared once, in the engine.

<details>
<summary>Plain-text version</summary>

```
  React / RHF / Formik                             slz-form
  ────────────────────                             ────────
  ① Input ──onChange──▶ ② state                   ① Input ──change──▶ ② FieldController
                          │                                               │
                   ③ schema / validate()               ③ Validator ───────┼─────── ④ Behaviors
                          │                              (valid?)         │   (lock, hide,
              ④ errors · touched · loading…                               │    load, prefill)
                          │                                               ▼
  ⑤ disabled = loading || submitting || !brand        ⑤ flags: valid · error · locked
    hidden   = !hasBrand && !isAdmin                             loading · invisible…
    showError = touched && !!error                                        │
                          │                                               ▼
  ⑥ relations between fields: useEffect / watch      ⑥ hasFlag("locked")  hasAny("error", "loading")
  ⑦ all of it replayed on every render                  the view reads, and that is all
```

</details>

What you write: rules and reactions, once. What you read: flags. What you no longer do: recompose `disabled`, `hidden` and `showError` in every component.

## What the engine brings

- **A single source of validity.** The validator judges the value; nothing else decides whether a field is valid.
- **Relations between fields are declared, not wired in the view.** A behavior watches other fields and locks, hides, loads or prefills; no `useEffect` to keep in sync.
- **The same code for every framework.** Rules and reactions live in the engine and serve React, plain DOM, and the adapters to come.

## Install

```bash
npm install core-slz-form                  # the engine, alone
npm install core-slz-form react-slz-form   # with the React adapter
```

## A form in a few lines

A minimal form, React flavour. [Get started](https://keleslz.github.io/slz-form/docs/getting-started/first-form) walks through a fuller one. First the form, its rule and its reaction, declared once:

```ts
// src/form/register.ts
import { behaviorsFor, FormController, FormRegister, IValidator, type ValidationReport } from "core-slz-form";
import { hooksForRegister } from "react-slz-form";

// The shape: what each field holds, and which forms the app has.
export type AddressFields = { country: string; postcode: string };
type Forms = { address: AddressFields };

// The form and the register, then the typed hooks derived from them.
export const addressForm = new FormController<AddressFields>({ name: "address" });
export const register = new FormRegister({ values: [addressForm] });
export const { formOf, useFieldOf } = hooksForRegister<Forms>(register);

// The rule: the only source of validity.
export class PostcodeValidator extends IValidator<string> {
    protected validate(value: string, report: ValidationReport): void {
        report.errorIf(!/^\d{5}$/.test(value), "5 digits expected");
    }
}

// The reaction: postcode stays locked until country is valid.
const { lockUntilValid } = behaviorsFor<AddressFields>();
export const lockWithoutCountry = lockUntilValid({ watch: ["country"] });
```

```tsx
// src/TextField.tsx: the view, written once per kind of field. It reads flags and forwards input.
import type { UseFieldParams } from "react-slz-form";
import { useFieldOf, type AddressFields } from "./form/register";

type Props = { form: "address"; name: keyof AddressFields; label: string }
    & Pick<UseFieldParams, "required" | "validator" | "behaviors">;

export function TextField({ form, name, label, required, validator, behaviors }: Props) {
    // Subscribe to this field only: the engine declares it on first render.
    const field = useFieldOf(form, { name, required, validator, behaviors });

    // Read the flags the engine decided.
    if (field.hasFlag("invisible")) return null;
    const disabled = field.hasAny("locked", "readonly");

    // Forward the user's gestures, display what the engine says.
    return (
        <label>
            {label}
            <input
                value={field.value ?? ""}
                disabled={disabled}
                onChange={(event) => field.onChange(event.target.value)}
                onFocus={field.onFocus}
                onBlur={field.onBlur}
            />
            {field.hasFlag("error") && <small>{field.error}</small>}
        </label>
    );
}
```

```tsx
<TextField form="address" name="country" label="Country" required />

<TextField
    form="address"
    name="postcode"
    label="Postcode"
    required
    validator={new PostcodeValidator()}
    behaviors={[lockWithoutCountry]}
/>
```

## One field, three blocks

```mermaid
flowchart TB
    V["① View<br/>the component, written once<br/>reads flags, forwards input"]
    VA["② Validator<br/>the business rule<br/>IValidator"]
    BE["③ Behavior<br/>the reaction to other fields<br/>behaviorsFor · IBehavior"]
    V --- F((field)) --- VA
    F --- BE
```

Reading: ① the view, written once per kind of field; ② the validator, written once per business rule; ③ the behavior, written once per reaction, or taken from `behaviorsFor`. A field assembles one of each, or several.

The same split, block by block and for each framework, is on the [implementation card of the home page](https://keleslz.github.io/slz-form/#implementation).

## What it is not

- **Not a UI kit.** It ships no components, no styling, no labels. Each validation issue carries a `code` and a `severity`; where and how to display it is the view's call.
- **Not a schema library.** Validators are code, not a DSL. You can wrap a schema library inside a validator if you want one.
- **Not React-only.** React is the first adapter, not the engine.

## Ecosystem

| Package | What it is |
|---|---|
| [`core-slz-form`](https://keleslz.github.io/slz-form/docs/getting-started/installation) | The framework-agnostic engine. Zero runtime dependencies. |
| [`react-slz-form`](https://keleslz.github.io/slz-form/docs/react/installation) | The React adapter: a few hooks, no provider, no context. |

Angular and Vue adapters are planned as `angular-slz-form` and `vue-slz-form`.

## License

[MIT](./LICENSE)
