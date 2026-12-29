---
id: installation
title: Installation
sidebar_position: 2
description: Installer les packages, ou lancer la démo depuis le dépôt.
---

# Installation

**Prérequis :** Node.js ≥ 20.19, npm. TypeScript en `strict: true` —
l'affinage des types des noms de champ et des valeurs en dépend.

## Dans votre application

```bash
npm install core-slz-form react-slz-form
```

:::warning Pré-publication
Rien n'est encore sur npm. Les noms `core-slz-form`, `react-slz-form`,
`angular-slz-form` et `vue-slz-form` sont libres, et l'API peut encore bouger.
:::

Le moteur seul suffit si vous n'utilisez pas React :

```bash
npm install core-slz-form
```

`core-slz-form` n'a **aucune dépendance de production** et n'expose que de l'**ESM** —
pas de build CommonJS.

### Une seule copie de chaque

De l'adapter React, `core-slz-form` et `react` sont des **peer dependencies** : votre
application doit résoudre une seule copie de chacun.

Deux copies de React cassent les hooks. Deux copies de `core-slz-form` cassent le
test `instanceof BehaviorState` du moteur — les flags sont alors
**silencieusement** ignorés, ce qui est bien pire qu'une erreur. Si un behavior
semble n'avoir aucun effet, vérifiez ce point d'abord.

## Depuis le dépôt

```bash
git clone https://github.com/keleslz/slz-form.git
cd slz-form
npm install     # npm workspaces: everything is linked locally
npm run dev     # opens the React demo
```

La démo, c'est **un formulaire, deux implémentations** : une commande de
véhicule de 33 champs, en création et en édition, avec listes dépendantes,
préremplissages, vérifications distantes, verrous par rôle et par canal. Un
onglet la déclare sur le moteur, l'autre l'écrit à la main en `useState` ; même
balisage, même API simulée, et un compteur de rendus par champ rend l'écart
visible. `npm run test:e2e` joue un scénario sur les deux onglets et compare ce
que l'utilisateur voit.

En développement, la démo pointe vers les **sources** des packages : modifier le
moteur recharge la démo à chaud, sans rebuild.

### Les vérifications

```bash
npm run typecheck      # all 3 workspaces
npm run lint
npm test               # engine unit tests
npm run test:e2e       # the demo in a real browser
npm run build          # packages (tsup) then demo (vite)
```

La CI rejoue tout cela sur chaque PR, plus le contenu réellement publié
(`npm pack --dry-run`).

## Le site de documentation

Il vit dans `website/`, **hors** des workspaces npm : Docusaurus tire beaucoup
de dépendances, et les jobs de CI du moteur n'ont pas à les payer.

```bash
npm install            # at the root first: TypeDoc reads the sources through this path
cd website
npm install
npm start
```
