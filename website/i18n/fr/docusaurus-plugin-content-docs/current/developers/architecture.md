---
id: architecture
title: Architecture du moteur
sidebar_position: 3
description: Comment core-slz-form est construit, d'après packages/form/src, pour qui modifie le moteur.
---

# Architecture du moteur

Cette page décrit comment `core-slz-form` est construit, d'après `packages/form/src`. Elle s'adresse à qui modifie le moteur. Pour l'utiliser, commencez par [Commencer](../index.md).

## Les pièces {#the-pieces}

| Pièce | Fichier | Rôle |
|---|---|---|
| [FormController](/docs/reference/core-slz-form/classes/FormController) | `src/form/FormController.ts` | Coordonne les champs d'un formulaire : il les crée par `field()`, propage les changements entre eux, publie l'instantané du formulaire et conduit la soumission. |
| [FieldController](/docs/reference/core-slz-form/classes/FieldController) | `src/field/FieldController.ts` | Possède un champ : sa valeur, ses interactions, les tranches d'état de ses behaviors et son validator. Il est la seule source de vérité pour ce champ. |
| [FieldArrayController](/docs/reference/core-slz-form/classes/FieldArrayController) | `src/array/FieldArrayController.ts` | Une liste de lignes répétables. Chaque ligne (`FieldArrayRow`) porte un identifiant stable et un `FormController` complet. |
| [FormRegister](/docs/reference/core-slz-form/classes/FormRegister) | `src/form/FormRegister.ts` | Le seul endroit qui connaît tous les formulaires de l'application, par nom. |
| `DependencyGraph` | `src/form/DependencyGraph.ts` | Les dépendances déclarées entre champs, avec l'index inverse utilisé pour propager. Refuse les cycles. |
| [BehaviorState](/docs/reference/core-slz-form/classes/BehaviorState) | `src/state/BehaviorState.ts` | La tranche d'état d'un seul behavior : une activité et des marqueurs. Objet immuable, chaque mutateur rend une nouvelle instance. |
| [IValidator](/docs/reference/core-slz-form/classes/IValidator) et ses dérivés | `src/validator/` | L'autorité de validité d'un champ. `DefaultValidator` est utilisé quand le champ n'en déclare pas, `CompositeValidator` agrège un tableau de validators, `DebouncedValidator` diffère l'exécution, `ExternalValidator` porte des constats venus de l'extérieur. |

Deux pièces plus petites complètent le tout. `Lifecycle` (`src/lifecycle/Lifecycle.ts`) est la garde de montage partagée par `FormController` et `FieldController`, avec trois états : `idle`, `mounted`, `unmounted`. `FieldHost` (`src/field/FieldHost.ts`) est l'interface étroite par laquelle un champ parle à son formulaire : `formView()`, `notifyFieldChanged()`, `reportEngineError()`. Le champ dépend de cette interface, pas de `FormController`.

## Le parcours d'un changement {#the-path-of-a-change}

Voici ce qui se passe quand la vue appelle `field.change(value)`.

1. **Garde.** Si le champ est démonté, rien ne se passe. Un champ pas encore monté accepte la valeur.
2. **Touché.** `change()` pose `touched = true`, puis appelle `assign(next)`. Une écriture faite par un behavior (`ctx.setValue`) passe aussi par `assign`, mais sans marquer le champ touché.
3. **Valeur.** `assign` compare avec `Object.is`. Une valeur identique s'arrête là. Sinon la valeur est écrite.
4. **Behaviors.** `runChange` appelle `dispatch` pour chaque behavior : le hook `onChange` reçoit le contexte et la nouvelle valeur. Chaque appel ouvre une passe (voir plus bas). Puis `commit()`.
5. **Validation.** `revalidate()` lance `runValidation()`. Le champ transmet `required`, `requiredMessage` et `requiredTrue` au validator par `setOptions`, efface les failures venues du validator, incrémente son `validationRun`, puis appelle `validator.handle(value, ctx)`.
6. **Jeton de run.** `IValidator.handle` incrémente son propre jeton `run`. Si une règle rend une promesse, le validator passe en `loading` et attend. Au retour, si un run plus récent a démarré entre-temps, le résultat est ignoré : un résultat périmé n'écrase jamais un plus frais. Sinon le verdict est publié, et le champ, abonné au validator, appelle `commit()`.
7. **Publication.** `commit()` construit un nouveau `FieldSnapshot`. S'il est égal à l'actuel (`equals`), rien n'est publié. Sinon le champ calcule ce qui a bougé, axe par axe : `value`, `validity` (le flag affiché ou le fait de bloquer) et `activity`. Il remplace l'instantané, prévient ses abonnés, puis appelle `host.notifyFieldChanged(name, changes)`.
8. **Formulaire.** `FormController.notifyFieldChanged` republie l'instantané du formulaire (son propre `commit()`, qui ne prévient ses abonnés que si l'instantané a changé). Si aucun axe n'a bougé, il s'arrête.
9. **Propagation.** Sinon il met le changement dans sa file, avec une profondeur de chaîne, et vide la file. Pour chaque entrée, `dispatch` lit `graph.observersOf(name)` et appelle `notifyDependency(view, changes)` sur chaque champ observateur.
10. **Observateurs.** Dans `FieldController.notifyDependency`, un behavior n'est réveillé que si l'un de ses `watch` vise ce champ avec un déclencheur qui a bougé (`value` par défaut). Son hook `onDependencyChanged` est alors appelé. Si le validator déclare ce champ dans son `watch` et que la valeur a bougé, le champ observateur revalide. Ses propres écritures repartent dans la file du formulaire.

Une écriture faite pendant la propagation est empilée dans la file au lieu d'être perdue. C'est ce qui permet à une chaîne synchrone a → b → c d'aller jusqu'au bout.

## Le graphe de dépendances {#the-dependency-graph}

Le graphe est enregistré au moment où un champ rejoint le formulaire. `FormController.field()` crée le contrôleur, l'attache, puis appelle `graph.register(name, controller.dependencies())`. Si l'enregistrement lève, le champ est retiré du formulaire et l'erreur remonte à l'appelant.

`FieldController.dependencies()` rend l'union, sans doublon, de deux listes : les noms du `watch` de chaque behavior, et le `watch` du validator. Une validation croisée est donc rejouée quand sa dépendance change, comme un behavior. Avant cela, la méthode refuse un `watch` déclaré avec un `on` vide :

```text
[slz] Behavior on "<field>" watches "<name>" with an empty `on`: it would never fire. Remove `on` for the default.
```

`DependencyGraph.register` refuse deux formes :

- un champ qui s'observe lui-même : `[slz] Field "<field>" cannot watch itself.`
- un cycle : `[slz] Circular field dependency: a → b → a`. Le chemin est construit avec `cycle.join(" → ")`. L'enregistrement est annulé avant de lever.

La recherche de cycle (`findCycle`) distingue la pile de récursion des nœuds déjà explorés. Un losange (a → b, a → c, b → d, c → d) est donc accepté : `d` est simplement atteint par deux chemins.

`observersOf(name)` rend les champs à réveiller quand `name` a changé. Une liste se déclare dans `watch` comme un champ : sa vue a pour valeur le tableau de ses lignes et pour verdict celui de l'ensemble.

La propagation est bornée par une profondeur de chaîne, pas par un volume. Cent champs qui observent le même pays font cent appels pour une seule étape. La borne est la constante `FormController.MAX_PROPAGATION_DEPTH`, qui vaut 50. Au-delà, la boucle lève :

```text
[slz] Propagation ne converge pas dans "<form>" après 50 maillons : un behavior écrit-il en boucle ?
```

Le graphe interdit déjà les cycles déclarés. Cette borne attrape les oscillations, comme le dit le commentaire de la constante. Voir aussi [Dépendances déclarées](../guides/dependencies.md).

## Les passes des behaviors {#behavior-passes}

Chaque appel d'un hook de behavior est une **passe**. Le code est dans `FieldController.dispatch` et les méthodes privées qui l'entourent.

### Ouverture et fermeture {#opening-and-closing}

1. La passe est ouverte avant l'appel du hook. Elle retient la génération du behavior, son compteur de réactions, les flags qu'elle ajoute (`added`) et si elle veut l'attente (`wantsLoading`).
2. Le contexte ([BehaviorContext](/docs/reference/core-slz-form/interfaces/BehaviorContext)) est construit pour cette passe, puis le hook est appelé dans `invoke`, qui attrape une exception synchrone.
3. Si le hook rend une `BehaviorState`, elle remplace la tranche du behavior. S'il ne rend rien, la tranche précédente est gardée : le behavior n'a pas d'avis.
4. Si le hook est synchrone, la passe se ferme tout de suite. Exception : si elle a demandé l'attente, elle reste ouverte, détachée.
5. Si le hook rend une promesse, la passe reste ouverte jusqu'à son retour. À la résolution, une `BehaviorState` rendue remplace la tranche. La passe se ferme, sauf si sa dernière parole est `ctx.state.loading()` : elle reste alors ouverte pour tenir l'attente.

### ctx.push et l'attente {#ctxpush-and-waiting}

`ctx.push(state)` publie un état intermédiaire hors de la valeur de retour. C'est le seul moyen d'afficher `loading` pendant un appel réseau, puisque rien n'est rendu pendant l'attente. L'écriture est attribuée à la passe qui pousse.

L'activité d'un behavior est dérivée de ses passes : il est en `loading` si et seulement si une de ses passes ouvertes veut l'attente. Une passe qui rend `ctx.state.idle()` dit seulement « moi, j'ai fini ». Elle n'éteint pas l'attente d'une autre passe du même behavior.

Une passe dont la promesse rejette rend ce qu'elle a ajouté, et rien d'autre (`release`). Ce qu'une autre passe a posé survit. Son erreur est routée vers `form.engineErrors`, et consignée dans les failures du champ sauf si une réaction plus récente de la même source l'a déjà remplacée. Un hook synchrone qui lève est routé de la même façon, mais sa passe se ferme sans rendre ce qu'elle avait poussé.

### Le signal et les passes supplantées {#the-signal-and-superseded-passes}

`ctx.signal` est l'`AbortSignal` du champ. Il est avorté au démontage, et remplacé à chaque montage. Un behavior doit le vérifier après chaque `await`.

Une passe peut aussi être supplantée sans que le signal soit avorté. Chaque behavior a un numéro de génération. `reset()` l'incrémente pour tous les behaviors du champ. `recover()`, appelé quand la soumission n'a pas convergé à temps, l'incrémente pour les behaviors restés en `loading` et rend toutes leurs passes. Dans une passe supplantée, `setValue`, `clear`, `setOptions` et `push` deviennent muets, et une promesse qui retombe lâche son attente sans rien écrire. Un rejet dans une passe supplantée n'est pas consigné.

Au démontage, le signal est avorté avant l'appel de `onUnmount`, donc les écritures y sont muettes. Les tranches reviennent à `BehaviorState.neutral` et les passes ouvertes sont fermées. Voir aussi [La passe interrompue](../model/interrupted-pass.md) et [Écrire un behavior](../model/behavior-and-validator.md#writing-a-behavior).

## La fusion des flags {#merging-flags}

L'état affiché d'un champ est un `UiState` (`src/state/UiState.ts`). Il a deux groupes exclusifs et une liste de marqueurs cumulés.

| Groupe | Valeurs | Qui le décide |
|---|---|---|
| Validité (exclusif) | `pristine`, `valid`, `error` | Le validator seul. `pristine` tant que le champ n'est pas touché. Pendant une revalidation, le dernier verdict est gardé. |
| Activité (exclusif) | `idle`, `loading` | `loading` si un behavior ou le validator est en vol. |
| Marqueurs (cumulés) | `MARKER_FLAGS` : `locked`, `readonly`, `invisible`, `required`, `touched`, `focused`, `mounted`, `submitting`, `failed`, plus les flags propres à l'application | L'union des marqueurs de tous les behaviors et de ceux du contrôleur. Un seul `lock()` suffit à verrouiller. |

Un behavior émet la disponibilité (`BEHAVIOR_FLAGS` : `locked`, `readonly`, `invisible`) et ses propres flags. Tout le reste est réservé au moteur. `BehaviorState.RESERVED_FLAGS` est dérivé, jamais recopié : `VALIDITY_FLAGS`, plus `ACTIVITY_FLAGS`, plus les `MARKER_FLAGS` qui ne sont pas dans `BEHAVIOR_FLAGS`. Les mots réservés sont donc `pristine`, `valid`, `error`, `idle`, `loading`, `required`, `touched`, `focused`, `mounted`, `submitting` et `failed`. `mark`, `unmark` et le constructeur de `BehaviorState` lèvent une `EngineGuardError` sur un mot réservé :

```text
[slz] `mark("error")` : "error" appartient au moteur. Un behavior émet la disponibilité (`lock`, `readOnly`, `hide`) et ses propres flags.
```

La fusion se fait dans `FieldController.buildSnapshot`, qui appelle `UiState.merge(validity, tranches, validatorEnVol, marqueursDuContrôleur)` :

- la validité vient de `resolveValidity`, à partir du statut du validator et de `touched` ;
- l'activité vaut `loading` si le validator est en vol ou si une tranche est en `loading` ;
- les marqueurs sont l'union des marqueurs des tranches et de ceux du contrôleur (`ownMarkers`) : `submitting` et `locked` pendant une soumission, `locked` et `readonly` posés par la vue, `required`, `failed` s'il y a une failure, `touched`, `focused`, `mounted`.

Au niveau du formulaire, `FormSnapshot` agrège les champs. Le formulaire est `valid` si aucun champ monté et visible n'a d'erreur bloquante, et si aucune liste n'en a. Le critère est `errors`, pas le flag `error` du champ : un formulaire prérempli et correct est valide sans avoir été touché. `values` contient tous les champs montés, masqués compris. Le vocabulaire du formulaire est clos (`FormFlag`) : `valid` / `error`, le statut `idle` / `submitting` / `submitted`, et `loading`, `touched`, `failed`. Voir [Les flags](../model/flags.md).

## Les erreurs du moteur {#engine-errors}

Le moteur ne journalise jamais. Ce qu'il attrape est rangé dans un tampon porté par le formulaire et lu par `form.engineErrors`. Ce tampon est hors de l'instantané : ce n'est pas de l'état de rendu. `engineErrors` rend une copie, des plus anciennes aux plus récentes.

Chaque entrée est un `EngineError` (`src/error/EngineError.ts`) :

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

- `kind` vaut `guard-violation` quand l'erreur est une `EngineGuardError`, et `hook-error` sinon. Le classement se fait par `instanceof` dans `FieldController.engineErrorKind`.
- `rule` n'existe que pour un validator : c'est le nom de la classe de la règle qui a cassé.

Ce qui est consigné :

- un hook de behavior qui lève, ou dont la promesse rejette : `scope: "behavior"` ;
- une règle de validation qui lève ou rejette : `scope: "validator"`. Un run de validation périmé est consigné ici, mais pas dans les failures du champ ;
- les gardes du moteur levées en `EngineGuardError` : un mot réservé passé à `mark`, `unmark` ou `new BehaviorState`, et un membre de `CompositeValidator` qui lit un champ absent de son `watch`.

Le tampon garde les 50 entrées les plus récentes : c'est la constante `FormController.ENGINE_ERROR_CAP`. `reset()` le vide. La soumission le laisse intact, pour qu'une erreur survenue en soumettant reste lisible après coup.

Un behavior ou une règle qui échoue laisse aussi une `FieldFailure` sur le champ (`field.failures`, flag `failed`), hors du verdict. Voir [Les erreurs du moteur](../guides/engine-errors.md).

## Les invariants {#the-invariants}

Les commentaires du moteur renvoient à des invariants numérotés. Le registre complet, avec l'endroit où chacun est tenu, est la section « Où chaque invariant est tenu » de [`docs/MODEL.md`](/conception/MODEL). Voici ceux que les sources énoncent, cités tels quels.

| Invariant | Ce que dit le code | Fichier |
|---|---|---|
| 2 | « Immutable value object: every mutator returns a new instance. A Behavior can therefore never leak state between two Fields, and the FieldController stays the single source of truth (invariant 2). » | `src/state/BehaviorState.ts` |
| 5, 6, 20 | « un champ ne peut écrire que dans son propre état (invariants 5, 6, 20). Pour remplir B depuis A, c'est B qui observe A, jamais A qui pousse vers B. » | `src/util/lookup.ts` |
| 7, 23 | « Fields this behavior reacts to. Nothing else is readable through `ctx.watched()` (invariants 7, 23). » | `src/behavior/IBehavior.ts` |
| 8 | « Read-only on everything it does not own (invariant 8); the only writes it can perform target its own field (invariants 5, 6, 20). » | `src/behavior/BehaviorContext.ts` |
| 9 | « Global read access to the form (invariant 9). » | `src/form/FormView.ts` |
| 10, 11, 22 | « Deliberately has no `subscribe`: reading the form from a behavior must never open a form-wide subscription, otherwise every field would re-render on any change (invariants 10, 11, 22). » | `src/form/FormView.ts` |
| 13 | « Autorité de validité pour un champ (invariant 13). » et « Les behaviors ne décident jamais de la validité ; ils y réagissent. » | `src/validator/IValidator.ts` |
| 13, 16 | « Always a validator: validity then has exactly one source, with no "is there one?" branch anywhere (invariants 13, 16). » | `src/field/FieldController.ts` |
| 14 | « Orchestrates the reactions of one field (invariant 14). » | `src/behavior/IBehavior.ts` |
| 17 | « Configuration is a single object; everything beyond `name` is optional (invariant 17). » | `src/field/FieldController.ts` |
| 22 | « That reference stability is what `useSyncExternalStore` requires, and what keeps a change on one field from re-rendering the others (invariant 22). » | `src/field/FieldSnapshot.ts` |
| 24 | « Cross-field reactivity, extracted out of the FormController so it does not grow into a God Object (invariant 24). » | `src/form/DependencyGraph.ts` |
| 25 | « Mount guard shared by FormController and FieldController », avec la mention « composition over duplication » et le renvoi à l'invariant 25. | `src/lifecycle/Lifecycle.ts` |
| 29 | « Un champ masqué en sort : il ne doit pas condamner la soumission (invariant 29, côté validité). » | `src/form/FormSnapshot.ts` |
| 32 | « Aucun booléen d'état (invariant 32) : un besoin de `isX` signale un flag manquant. » | `src/field/FieldSnapshot.ts` |
| 33 | « Les groupes exclusifs restent clos (invariant 33). » | `src/state/BehaviorState.ts` |
| 38 | « Le moteur ne loggue jamais (invariant 38) » | `src/error/EngineError.ts` |
| 40 | « Une failure vit dans le snapshot du champ, allume le flag `failed`, et ne pèse jamais sur le verdict (invariant 40, arbitrage 44). » | `src/error/FieldFailure.ts` |

Le texte entre guillemets omet les marques d'emphase Markdown des commentaires. Une modification qui touche l'un de ces points doit garder l'invariant, ou le rediscuter dans [`docs/MODEL.md`](/conception/MODEL).
