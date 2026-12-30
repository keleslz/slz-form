---
id: the-problem
title: Le problème
sidebar_position: 1
description: Tous les projets se heurtent aux mêmes problématiques de plomberie d'état qu'un formulaire réclame, et il est difficile de garder cette codebase saine lorsque cette plomberie se multiplie.
---

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

# Le problème

Même en sachant ranger son code, écrire des composants génériques, isoler des règles métier : tous les projets se heurtent aux mêmes problématiques de **plomberie d'état** qu'un formulaire réclame, et il est difficile de garder cette codebase saine lorsque cette plomberie se multiplie à chaque évolution des specs du formulaire. Un select dont les options dépendent d'un autre champ, écrit en React, donne déjà ceci (selon le mode d'implémentation) :

<Tabs>
  <TabItem value="hooks" label="Hooks nus" default>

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
  <TabItem value="custom" label="Hook maison">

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

Quatre écritures qui marchent et laissent à votre charge :

- **Déclaration du graphe des dépendances à la main.** Les dépendances de réactivité entre champs sont définies manuellement dans des tableaux de `useEffect`. Au dixième champ, l'ordre de résolution des états et les boucles se découvrent un jour par hasard, et à ce stade personne n'ose y toucher.
- **L'asynchrone déborde.** Une réponse qui arrive après la suivante, un appel qui continue après le démontage, une soumission pendant un chargement : chaque cas se gère à la main, une variable `stale` dans chaque effet pour jeter la réponse d'un appel dépassé, comme dans les onglets ci-dessus, ou une bibliothèque de requêtes pour le faire à votre place, et le cas qu'on oublie finit en bug.
- **Les états se recomposent en booléens.** `disabled={loading || submitting || !brand}` revient, un peu différent, dans chaque champ. Rien n'empêche un spinner sur un champ en erreur, et oublier de remettre `touched` à zéro au changement de marque affiche « requis » sur un select qu'on vient de vider : les états impossibles s'écrivent.
- **La validité n'a pas d'autorité.** Le schéma, l'effet, la réponse du serveur et le composant peuvent tous la toucher, et quand deux sources se contredisent, personne n'arbitre.
- **Les rendus débordent.** Remonter la valeur au parent pour le bouton de soumission re-rend tous les autres champs à chaque frappe.
- **La logique est prisonnière du framework.** Un changement de framework force à réécrire toute la logique des formulaires, règles, réactions, chargements, et à la retester, puisqu'elle vit dans ses composants.

La promesse du moteur : c'est que le **vingtième champ coûte autant que le premier**, et que les cas qui font mal, course entre deux réponses, dépendances croisées, soumission pendant un chargement, sont déjà traités, une fois, dans le moteur. [La page d'accueil](/) simule des changements de règles métier d'un formulaire durant 20 jours.

## Le même champ, avec le moteur {#the-same-field-with-the-engine}

La réaction se déclare une fois, dans le module qui déclare le formulaire. `loadOptions` est l'un des [behaviors](../model/behavior-and-validator.md#writing-a-behavior) prêts à l'emploi ; cette forme typée vient de `const { loadOptions } = behaviorsFor(form)`, voir [Premier formulaire](first-form.md#the-ready-made-behaviors) :

```ts
const modelOptions = loadOptions({
    field: "model",
    watch: ["brand"],
    fetch: ({ brand }) => fetchModels(brand),   // brand: string | undefined, no cast
});
```

La vue dit seulement quel champ elle affiche et ce qu'on lui branche (`SelectField` est un composant de la démo, pas de slz-form) :

```tsx
<SelectField name="model" label="Model" required behaviors={[modelOptions]} />
```

Plus de `useState`, plus de `useEffect`, plus de spinner câblé à la main, plus de `disabled` fait de trois booléens. Pendant le chargement des options, le champ porte `loading` et `locked` ; quand `brand` change, la sélection est vidée et la liste se recharge.

## Ce que le moteur garantit {#what-the-engine-guarantees}

**Les dépendances sont déclarées :** un champ indique explicitement, par le biais d'un behavior ou d'un validator, à quels champs il s'abonne pour écouter leurs changements d'état. Pour aller plus loin, [les dépendances déclarées](../guides/dependencies.md).

**L'asynchrone est tenu :** quand un appel réseau est dépassé par un plus récent, sa réponse est ignorée. Quand un champ disparaît de l'écran, son appel en cours est annulé. Quand on soumet, le moteur attend la fin des appels en cours avant de répondre. Pour aller plus loin, [une passe interrompue n'est pas un verdict](../model/interrupted-pass.md) et [soumettre un formulaire](../guides/submit.md).

**La validité a une seule source :** seul le validator d'un champ décide si sa valeur est acceptée. Un behavior peut verrouiller, masquer ou remplir un champ, il ne peut pas le déclarer valide ou invalide. Pour aller plus loin, [validation](../guides/validate.md).

**Les états impossibles ne s'écrivent pas :** un champ ne peut pas être à la fois `valid` et `error`, ni `idle` et `loading`, poser l'un retire l'autre. Les flags comme `locked` ou `invisible` s'additionnent quand plusieurs behaviors les posent, et aucun n'efface celui d'un autre. Pour aller plus loin, [les flags](../model/flags.md).

**Un champ qui change ne re-rend pas les autres :** chaque composant de champ s'abonne à son champ seulement, taper dans un champ ne redessine que ce champ. Un composant qui a besoin de tout le formulaire, comme le bouton d'envoi, s'y abonne explicitement. Pour aller plus loin, [les hooks](../react/hooks.md) et [s'abonner aux changements d'un champ ou du formulaire](../guides/without-a-framework.md#sabonner).

**Tout est typé depuis une seule déclaration :** vous déclarez une fois ce que vaut chaque champ. Ensuite, un nom de champ mal écrit ou une valeur du mauvais type est une erreur de compilation, dans les behaviors comme dans les composants. Pour aller plus loin, [premier formulaire](first-form.md).

**Écrit une fois, pour tous les frameworks :** les règles et les behaviors ne dépendent pas d'un quelconque framework ou lib. Le même code sert avec React aujourd'hui, Angular ou Vue demain, et se teste sous Node sans navigateur. Pour aller plus loin, [sans framework](../guides/without-a-framework.md).
