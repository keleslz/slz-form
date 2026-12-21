---
id: utilities
title: Utilitaires
description: Les fonctions utilitaires publiques exportées par le cœur de slz-form.
---

# Utilitaires

Commencez par `behaviorsFor(form)` pour obtenir des helpers typés selon les
champs de votre formulaire. Ce tableau recense les utilitaires exportés par
`slz-form`. Deux autres helpers, `suggest` et `lockUntilValid`, ne sont
disponibles que via `behaviorsFor`.

| Helper | Ce qu'il fait | Guide | API |
|---|---|---|---|
| `behaviorsFor` | Lie les behaviors prêts à l'emploi aux noms et aux types des champs du formulaire. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/behaviorsFor) |
| `clearOn` | Efface la valeur et l'état `touched` du champ quand un champ observé passe d'une valeur non vide à une autre. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/clearOn) |
| `createBehavior` | Type un objet behavior personnalisé sans imposer de classe. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/createBehavior) |
| `dependsOn` | Exécute un effet personnalisé quand la valeur d'un champ observé change. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/dependsOn) |
| `hideWhen` | Pose le flag `invisible` tant qu'une condition est vraie. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/hideWhen) |
| `loadOptions` | Charge les options du champ au montage par défaut et peut les recharger lors d'un changement. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/loadOptions) |
| `lockWhile` | Pose le flag `locked` tant qu'une condition est vraie. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/lockWhile) |
| `lockedWhilePending` | Avec `pending: lockedWhilePending`, pose `loading` et `locked` pendant le traitement asynchrone. | [Premier formulaire : options d'attente](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/variables/lockedWhilePending) |
| `lookup` | Récupère et écrit une valeur quand le champ ou un champ observé change. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/lookup) |
| `openWhilePending` | Avec `pending: openWhilePending`, pose `loading` sans verrouiller le champ. | [Premier formulaire : options d'attente](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/variables/openWhilePending) |
| `prefill` | Récupère et renseigne la valeur au montage sans marquer le champ comme touché. | [Préremplir un champ](./prefill.md) | [Référence](/docs/reference/slz-form/functions/prefill) |
| `readOnly` | Pose `readonly` au montage pour que la vue affiche la valeur sans laisser l'utilisateur la modifier. | [Premier formulaire](../getting-started/first-form.md#the-ready-made-behaviors) | [Référence](/docs/reference/slz-form/functions/readOnly) |
