---
id: interfield-relations
title: Inter-field relations
sidebar_position: 2
description: An inter-field relation is a field that reacts to another one, declared once next to the form with behaviorsFor.
---

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

# Inter-field relations

An **inter-field relation** is a field that reacts to another one: the postcode is locked as long as the country is not valid, it empties when the country changes, and the list of cities reloads from the country and the postcode. Every form has a few of them; big ones have dozens.

## By hand

<Tabs groupId="framework" queryString>
  <TabItem value="core" label="Vanilla JS" default>

Without an engine, the relation lives in the view: one listener per field, the state of the other fields updated by hand, and the edge cases to handle yourself, like a network answer that arrives after the next one.

```ts
// src/main.ts, by hand
import { listCities } from "./api/addressApi";

const country = document.querySelector<HTMLInputElement>("#country")!;
const postcode = document.querySelector<HTMLInputElement>("#postcode")!;
const city = document.querySelector<HTMLSelectElement>("#city")!;
let lastRequest = 0;

function sync(): void {
    const locked = country.value === "";
    postcode.disabled = locked;
    city.disabled = locked;
}

async function reloadCities(): Promise<void> {
    if (country.value === "") {
        city.replaceChildren();
        return;
    }
    const request = ++lastRequest;
    city.setAttribute("aria-busy", "true");
    const cities = await listCities(country.value, postcode.value);
    if (request !== lastRequest) return;            // a newer request is in flight
    city.replaceChildren(...cities.map((c) => new Option(c.name, c.id)));
    city.setAttribute("aria-busy", "false");
}

country.addEventListener("input", () => {
    postcode.value = "";                             // the dependent fields no longer make sense
    city.value = "";
    sync();
    void reloadCities();
});
postcode.addEventListener("input", () => void reloadCities());
sync();
```

  </TabItem>
  <TabItem value="react" label="React">

Without an engine, the relation lives in the view: one state per field, one effect per reaction, and the edge cases by hand, like a network answer that arrives after the next one.

```tsx
// src/page/AddressView.tsx, by hand
import { useEffect, useState } from "react";
import { listCities, type City } from "../api/addressApi";

export function AddressView() {
    const [country, setCountry] = useState("");
    const [postcode, setPostcode] = useState("");
    const [city, setCity] = useState("");
    const [cities, setCities] = useState<City[]>([]);
    const [loadingCities, setLoadingCities] = useState(false);

    // country changed: the dependent fields no longer make sense
    useEffect(() => {
        setPostcode("");
        setCity("");
    }, [country]);

    // reload the cities, and ignore an answer that arrives too late
    useEffect(() => {
        if (country === "") {
            setCities([]);
            return;
        }
        let alive = true;
        setLoadingCities(true);
        listCities(country, postcode).then((result) => {
            if (!alive) return;
            setCities(result);
            setLoadingCities(false);
        });
        return () => { alive = false; };
    }, [country, postcode]);

    const locked = country === "";
    return (
        <form>
            <input value={country} onChange={(e) => setCountry(e.target.value)} />
            <input value={postcode} disabled={locked} onChange={(e) => setPostcode(e.target.value)} />
            <select value={city} disabled={locked} aria-busy={loadingCities} onChange={(e) => setCity(e.target.value)}>
                {cities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
        </form>
    );
}
```

  </TabItem>
</Tabs>

Three reactions and the view gets complex. It has to be rewritten for another framework, each reaction re-renders the whole form, and the race between two answers is handled by hand.

## With slz-form

The relation is declared **once**, next to the form, and the receiving field does the work: it names in `watch` what it observes. The helpers of `behaviorsFor` cover the common relations.

```ts
// src/form/address/behaviors.ts
import { behaviorsFor } from "core-slz-form";
import type { AddressFields } from "../addressForm";
import { listCities } from "../../api/addressApi";

const { clearOn, loadOptions, lockUntilValid } = behaviorsFor<AddressFields>();

// locked until country is accepted by its own validator
export const lockWithoutCountry = lockUntilValid({ watch: ["country"] });

// emptied, value and touched, when country moves from one value to another
export const clearOnCountryChange = clearOn({ watch: ["country"] });

// reloaded when country or postcode changes; the field is loading meanwhile,
// and an answer that arrives after a newer change is ignored
export const loadCityOptions = loadOptions({
    field: "city",
    watch: ["country", "postcode"],
    debounce: 300,
    fetch: async ({ country, postcode }) => {
        const cities = await listCities(country, postcode);
        return cities.map((c) => ({ value: c.id, label: c.name }));
    },
});
```

In the view, all that is left is to put the behaviors on the fields. The field component reads flags, `locked` and `loading`, and the `options` list.

<Tabs groupId="framework" queryString>
  <TabItem value="core" label="Vanilla JS" default>

```ts
createTextField({ form: "address", name: "postcode", label: "Postcode", required: true, behaviors: [lockWithoutCountry, clearOnCountryChange] });
createSelectField({ form: "address", name: "city", label: "City", required: true, behaviors: [lockWithoutCountry, clearOnCountryChange, loadCityOptions] });
```

  </TabItem>
  <TabItem value="react" label="React">

```tsx
<TextField form="address" name="postcode" label="Postcode" required behaviors={[lockWithoutCountry, clearOnCountryChange]} />
<SelectField form="address" name="city" label="City" required behaviors={[lockWithoutCountry, clearOnCountryChange, loadCityOptions]} />
```

  </TabItem>
</Tabs>

## What you gain

- **The rule is written once**, next to the form, not in the view. It can be tested in Node, without rendering.
- **The same code serves React and plain JavaScript**: only the field component changes.
- **The view decides nothing**: it reads `locked`, `loading`, `invisible` and the list of options.
- **The edge cases belong to the engine**: a late answer is ignored, an unmounted field cancels its call through `ctx.signal`, a dependent field that changes re-renders only itself.
- **A cycle is refused** when the field is created: two fields that observe each other are a design error, seen right away.

## Setup

1. Declare the behaviors in a module next to the form, with `behaviorsFor<Fields>()` so that they are typed by the map.
2. Put them on the field where it is rendered, in `behaviors`. A field carries as many as it needs, and each one keeps its own slice of flags.
3. `watch` names the observed fields. By default, their **value** wakes the behavior up; `{ field, on: ["validity"] }` or `["activity"]` reacts to their verdict or to their loading: [what wakes a behavior up](../guides/dependencies.md#what-wakes-a-behavior-up).
4. A field reads its neighbors, it never writes to them. The read goes through `ctx.watched(name)`, and a name missing from `watch` throws an error: [reading a watched field](../guides/dependencies.md#reading-a-watched-field).

The nine helpers and their options: [`behaviorsFor`](/docs/reference/core-slz-form/functions/behaviorsFor) in the reference. When none fits, write your own: [Writing a behavior](./behavior-and-validator.md#writing-a-behavior).
