---
id: interfield-relations
title: Relations inter-champs
sidebar_position: 2
description: Une relation inter-champs, c'est un champ qui réagit à un autre, déclarée une fois à côté du formulaire avec behaviorsFor.
---

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

# Relations inter-champs

Une **relation inter-champs**, c'est un champ qui réagit à un autre : le code postal est verrouillé tant que le pays n'est pas valide, il se vide quand le pays change, et la liste des villes se recharge d'après le pays et le code postal. Chaque formulaire en a quelques-unes ; les gros en ont des dizaines.

## À la main {#by-hand}

<Tabs groupId="framework" queryString>
  <TabItem value="core" label="Vanilla JS" default>

Sans moteur, la relation vit dans la vue : un écouteur par champ, l'état des autres champs mis à jour à la main, et les cas limites à gérer soi-même, comme une réponse réseau qui arrive après la suivante.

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

Sans moteur, la relation vit dans la vue : un état par champ, un effet par réaction, et les cas limites à la main, comme une réponse réseau qui arrive après la suivante.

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

Trois réactions et la vue se complexifie. Elle est à réécrire pour un autre framework, chaque réaction re-rend tout le formulaire, et la course entre deux réponses est gérée à la main.

## Avec slz-form {#with-slz-form}

La relation se déclare **une fois**, à côté du formulaire, et c'est le champ qui reçoit qui travaille : il nomme dans `watch` ce qu'il observe. Les helpers de `behaviorsFor` couvrent les relations courantes.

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

Dans la vue, il ne reste qu'à poser les behaviors sur les champs. Le composant de champ lit des flags, `locked` et `loading`, et la liste `options`.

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

## Ce que vous gagnez {#what-you-gain}

- **La règle est écrite une fois**, à côté du formulaire, pas dans la vue. Elle se teste sous Node, sans rendu.
- **Le même code sert à React et au JavaScript nu** : seul le composant de champ change.
- **La vue ne décide rien** : elle lit `locked`, `loading`, `invisible` et la liste d'options.
- **Les cas limites sont au moteur** : une réponse en retard est ignorée, un champ démonté annule son appel par `ctx.signal`, un champ dépendant qui change ne re-rend que lui.
- **Un cycle est refusé** à la création du champ : deux champs qui s'observent l'un l'autre sont une erreur de conception, vue tout de suite.

## Mise en place {#setup}

1. Déclarez les behaviors dans un module à côté du formulaire, avec `behaviorsFor<Fields>()` pour qu'ils soient typés par la map.
2. Posez-les sur le champ là où il est rendu, dans `behaviors`. Un champ en porte autant qu'il faut, chacun garde sa tranche de flags.
3. `watch` nomme les champs observés. Par défaut, c'est leur **valeur** qui réveille le behavior ; `{ field, on: ["validity"] }` ou `["activity"]` réagit à leur verdict ou à leur chargement : [ce qui réveille un behavior](../guides/dependencies.md#ce-qui-réveille-un-behavior).
4. Un champ lit ses voisins, il ne leur écrit jamais. La lecture passe par `ctx.watched(name)`, et un nom absent de `watch` lève une erreur : [lire un champ observé](../guides/dependencies.md#reading-a-watched-field).

Les neuf helpers et leurs options : [`behaviorsFor`](/docs/reference/core-slz-form/functions/behaviorsFor) dans la référence. Quand aucun ne convient, écrivez le vôtre : [Écrire un behavior](./behavior-and-validator.md#writing-a-behavior).
