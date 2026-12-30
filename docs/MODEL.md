---
id: MODEL
title: Modélisation du core
sidebar_label: Modèle, arbitrages, invariants
description: Le registre des décisions — objectif, entités, arbitrages tranchés, et où chaque invariant est tenu.
---

# slz-form — modélisation du core

> Document de référence à valider. Il fixe l'objectif, les entités, les
> arbitrages tranchés et la façon dont chaque invariant est tenu.
> Statut : implémenté, couvert par `packages/form/test` (260 tests) et `packages/react-form/test` (19 tests) ; le parcours
> navigateur (`examples/react`, 43 assertions) couvre le socle, pas encore les
> listes répétables ni `readonly`.

---

## 1. Objectif

Éliminer le code répétitif réécrit à chaque input d'une application front :
`value`/`onChange`, `touched`/`blur`, état de validation, verrouillage pendant
un appel async, prefill depuis une API, spinner, `disabled` pendant la
soumission, options chargées en API, champs conditionnels.

Le principe directeur : **on déclare ce que le champ est et les comportements
qu'on lui branche ; le core orchestre le reste, et l'UI est pilotée par les
flags.** Un composant ne décide de rien — il lit un état et se rend.

Le core est en JS pur, sans aucune dépendance framework. Chaque framework a son
adapter au-dessus (React fourni ici ; Angular et Vue suivront le même contrat).

---

## 2. Le modèle d'état — des flags, et deux fonctions

C'est la décision structurante, celle dont tout le reste découle.

**Ce qu'un champ *est* se lit en flags ; ce qu'il *contient* se lit en données.**
La frontière est là et nulle part ailleurs : besoin du message d'erreur →
`errors` ; besoin de savoir s'il faut l'afficher → `hasFlag("error")`. Aucun
booléen d'état n'existe dans la surface de lecture (invariant 32) : un besoin de
`isX` signale un flag manquant ou un mot mal choisi, pas un accesseur à ajouter.

### Les deux fonctions

```ts
field.hasFlag("loading", "invisible")   // ET  — toutes présentes
field.hasAny("locked", "readonly")      // OU  — au moins une
```

Les mêmes deux, au champ comme au formulaire. Sans le ET, une condition composée
retombe sur des booléens — c'est très exactement ce qui s'était produit.

### Deux natures, une règle par nature

Une union naïve (`Set`) produit des états impossibles : deux behaviors qui
émettent l'un `pristine` et l'autre `error` donnent `["pristine", "error"]`, qui
n'est pas un état. D'où deux natures :

- **exclusive** — une valeur à la fois, poser l'une retire l'autre ;
- **cumulée** — un ensemble, l'union fait foi (un seul `lock()` verrouille), et
  **l'absence vaut défaut**.

**Conséquence directe : « supprimer un flag » devient défini.** Dans un groupe
exclusif on remplace, parmi les flags cumulés on cesse d'émettre. L'UI suit
mécaniquement, sans qu'aucun composant ne soit modifié.

### Les flags d'un champ

| Flag | Nature | Émetteur | Sens |
|---|---|---|---|
| `pristine` · `valid` · `error` | exclusive | le **Validator** seul | la validité **affichée** — `pristine` tant que le champ n'a pas été touché |
| `idle` · `loading` | exclusive | Behaviors + Validator | un travail est en vol |
| `locked` | cumulée | Behaviors + Controller + vue | grisé, hors saisie — affichage seul, le moteur ne refuse pas l'écriture (arbitrage 39) |
| `readonly` | cumulée | Behaviors + vue | lisible et sélectionnable, non modifiable — affichage seul (arbitrage 39) |
| `invisible` | cumulée | Behaviors | pas rendu — hors validité, mais dans le payload tant que monté (invariant 29) |
| `required` | cumulée | le Controller | obligatoire |
| `touched` · `focused` | cumulée | le Controller | l'interaction |
| `mounted` | cumulée | le Controller | fait partie du formulaire qu'on remplit |
| `submitting` | cumulée | le Controller | le formulaire est en train de partir — accompagne `locked` |
| `failed` | cumulée | le Controller | quelque chose a cassé autour du champ, consigné dans `failures` — hors verdict (invariant 40, arbitrage 44) |
| *ceux de l'application* | cumulée | Behaviors | voir plus bas |

### Les flags d'un formulaire — les mêmes mots

| Flag | Nature | Sens |
|---|---|---|
| `valid` · `error` | exclusive | le **verdict** : le formulaire part, ou pas |
| `idle` · `submitting` · `submitted` | exclusive | où en est l'envoi — c'est `FormStatus` |
| `loading` | cumulée | un travail asynchrone est en vol quelque part |
| `touched` | cumulée | au moins un champ a été touché |
| `failed` | cumulée | au moins un champ monté porte une failure |

```tsx
<button disabled={!form.hasFlag("valid", "idle")}>Envoyer</button>
```

`idle` n'appartient pas au même groupe des deux côtés, et c'est voulu : au champ
il s'oppose à `loading` (un travail est en vol), au formulaire à `submitting`
(l'envoi est parti). Un formulaire peut donc être `idle` **et** `loading` — un
lookup tourne, mais rien n'est en cours d'envoi. Le bouton ci-dessus reste actif
dans ce cas, à raison : `submit()` fait partir le différé puis **attend** que
plus rien ne soit en vol avant de juger (arbitrage 19).

Une nuance, structurelle, à ne pas perdre : au **champ**, `error` est ce qu'on
*affiche*, et il reste éteint tant qu'on n'a pas touché — un prefill n'allume
rien. Au **formulaire**, il n'y a rien à afficher : `error` y est ce qui est
*vrai*, et un formulaire prérempli et faux ne part pas. C'est l'arbitrage 24,
tenu par cette répartition plutôt que par un booléen `isBlocking`. Le verdict
d'un champ pris isolément, c'est `errors` non vide.

Une **liste** suit la règle du formulaire, avec le vocabulaire du champ : elle
n'est jamais `pristine`, puisqu'elle n'est pas quelque chose qu'on touche.

### Les flags de l'application

Le vocabulaire du moteur ne peut pas prévoir les besoins d'un produit — un
skeleton, une vérification métier en cours. Un behavior publie donc les siens :

```ts
ctx.state.mark("skeleton")     //  … et  ctx.state.unmark("skeleton")
field.hasFlag("skeleton")      //  la vue en décide, le moteur transporte
```

**Uniquement du côté cumulé.** C'est là que deux behaviors s'additionnent sans
pouvoir se contredire, donc ouvrir est sans risque. Les groupes exclusifs, eux,
restent fermés : c'est là qu'on publierait un état qui n'existe pas.

La garde est dans le code, pas seulement dans la doc : `mark`, `unmark` **et le
constructeur de `BehaviorState`** refusent les mots du moteur, la liste
`RESERVED_FLAGS` que `BehaviorState` garde en privé et expose par `isReservedFlag`. Les trois, parce qu'un behavior *retourne* une tranche :
garder la porte sans garder le mur laissait `new BehaviorState("idle",
["error"])` republier l'état impossible. `mark("error")` publierait
`pristine` *et* `error` ; `mark("loading")` allumerait une activité que rien ne
pourrait éteindre, puisque l'union des flags cumulés ne se soustrait pas. Un
behavior émet la disponibilité — `lock()`, `readOnly()`, `hide()` — et ses
propres mots.

```ts
snapshot.flags   // ["valid", "idle", "mounted", "required", "touched"] — projection plate
```

---

## 3. Entités

```
FormRegister              tous les formulaires de l'app          (≈ root reducer)
  └── FormController      un formulaire, orchestre ses Fields    (≈ slice)
        ├── DependencyGraph   réactivité inter-champs, détection de cycles
        └── FieldController   un input : valeur, interactions, flags, validité
              ├── IBehavior[]     réactions          → émettent un BehaviorState
              ├── IValidator      validité           → autorité unique
              └── FieldSnapshot   ce que le consommateur rend
```

### FormRegister
Instanciable au niveau module, ne prend que des instances de `FormController` :
`new FormRegister<Forms>({ values: [carForm, ...] })`. Il connaît l'état de tous
les formulaires (`snapshots()`), refuse les doublons de nom, et expose
`require(name)` qui échoue bruyamment sur une faute de frappe. C'est le fichier
qui répond à « quels formulaires a mon app ? ». `Forms` est la map des
formulaires de l'application (`FormsShape`) : elle rattache chaque nom à sa map
de champs. `get`, `require` et `formOf` rendent le formulaire typé par elle.
`formOf` est lié à l'instance, pour que le module du registre l'exporte une
fois : `export const { formOf } = register;`. Côté React,
`hooksForRegister(register)` déduit la map du registre, rend le même `formOf`
et ajoute `useFieldOf(form, params)`. Sans paramètre de type, le registre
accepte tout nom et rend un `FormController<any>`.

### FormController
`new FormController<CarFields>({ name })` — la map déclare ce que vaut chaque
champ, et le narrowing en découle partout. Orchestrateur des Fields et **endroit où un
field rejoint un form** : `form.field(name, params)` crée le champ au premier
appel et rend la même instance ensuite. Conséquence recherchée : ajouter un
input, c'est une ligne dans la vue, rien à déclarer en amont.

Il reste un coordinateur, pas un God Object : le graphe de dépendances est dans
`DependencyGraph`, l'état par champ dans chaque `FieldController`, l'agrégat
dans `FormSnapshot`.

### Lifecycle
Un seul objet, composé par le Form **et** par le Field. Trois états
(`idle` / `mounted` / `unmounted`) plutôt que deux booléens indépendants qui
peuvent diverger ; `isMounted` et `isUnmounted` en sont dérivés. `update(fn)`
n'exécute que si monté — le garde vit à un seul endroit.

### FieldController
```ts
new FieldController({ name, required?, requiredMessage?, requiredTrue?,
                      initialValue?, validator?, behaviors?, options? })
// validator : un IValidator, ou un tableau (arbitrage 23)
```
Lifecycle (`mount` / `update` / `unmount` / `reset`), événements (`change` /
`blur` / `focus` / `submit`), lecture (`hasFlag(...)` / `hasAny(...)`, `snapshot`, `listen`,
`view()`), et deux méthodes que le FormController pilote seul : `validateNow()`
et `recover()`.

Il est source de vérité pour **son** champ et rien d'autre : il peut lire le
form, jamais écrire dans un autre champ.

### IBehavior
```ts
interface IBehavior<T> {
    readonly watch?: readonly WatchTarget[];   // "postcode" | { field, on: [...] }
    onMount?, onChange?, onFocus?, onBlur?, onSubmit?,
    onDependencyChanged?, onUnmount?
}
```
Un hook retourne un `BehaviorState` (sa tranche), une promesse de `BehaviorState`,
ou rien — « rien » signifiant « je ne me prononce pas », la tranche précédente
est conservée.

`BehaviorState` est un **objet valeur immuable** : `ctx.state.loading().lock()`.
Le Behavior ne stocke pas l'état du champ ; il le retourne et le Controller le
range. Une instance peut porter de la **configuration** (une URL, un debounce),
jamais de l'état — sinon partager une instance entre deux champs les couplerait.

Pour muter avant/après un appel API, `ctx.push(state)` publie un état
intermédiaire : pendant un `await`, rien n'est retourné, donc `loading` ne
serait jamais visible autrement.

L'écriture de **bas niveau** est la classe `Behavior<TFields, T, M>` : les
sept hooks déclarés, `watch` contraint aux noms de la map, et
`this.watched(ctx, name)` qui rend la vue d'un champ de la map **typée** — le
même pont que `behaviorsFor().watched`, porté par la classe (arbitrage 42) ;
que le nom figure dans `watch` reste vérifié par le moteur, à l'exécution. Un
`IBehavior` littéral reste possible ; il n'a pas la map.

### IValidator
Classe abstraite **générique** : `IValidator<T>`. C'est ce qui lui permet de
couvrir texte, nombre, booléen, liste d'options, fichier, date, heure et
datetime — chaque sous-classe valide son propre `T`, sans un seul cast.

```ts
class EmailValidator extends IValidator<string> {
    protected validate(value: string, report: ValidationReport) {
        report.errorIf(!EMAIL.test(value), "Adresse email invalide");
    }
}
```
Les erreurs passent par un `ValidationReport` **propre à chaque run** : deux
validations async concurrentes entremêleraient leurs messages sinon. Un jeton de
run monotone garantit qu'un résultat périmé n'écrase pas un plus frais.

Le validator **déclare ce qu'il lit** et reçoit une vue en lecture, ce qui rend
la validation croisée exprimable sans sortir du modèle. Ses dépendances entrent
dans le même graphe que celles des behaviors : la règle est donc rejouée quand
sa dépendance change, sans que l'appelant s'en occupe.

```ts
class SameAsPassword extends IValidator<string> {
    readonly watch = ["password"];
    protected validate(value: string, report: ValidationReport, ctx: ValidationContext) {
        report.errorIf(value !== ctx.watched("password")?.value, "Ne correspond pas");
    }
}
```

Un constat porte une **gravité** et un **code**. `warn()` signale sans bloquer ;
le `code` permet à la vue de router — snackbar, sous le champ, ou nulle part.
Le moteur transporte, il ne décide pas de l'affichage.

Les validators se **composent** : `validator: [rules, serverIssues]`. Chaque
membre garde ses règles, leurs constats sont agrégés, et la validité reste
décidée par un validator. C'est ce qui permet à `ExternalValidator` de porter
une erreur serveur sans que l'invariant 13 bouge.

Une règle n'est pas consultée sur une valeur vide, sauf si elle déclare
`validateWhenEmpty` — nécessaire quand c'est elle qui décide de l'obligation
(« obligatoire si le compte est pro »).

**Ce qui se passe quand une règle casse** (invariant 31). Une règle qui lève, ou
dont la promesse rejette — un réseau tombé, une réponse illisible — n'a rendu
**aucun verdict**. Le moteur ne l'invente pas à sa place :

- ce que les autres règles ont déjà refusé est publié : un refus reste un refus,
  et les avertissements posés avant la panne aussi ;
- s'il n'y a aucun refus, la valeur est publiée **non vérifiée** : un constat
  bloquant de `code: "unverified"`. Deux réponses étaient tentantes et toutes
  deux fausses — la déclarer valide laisse passer ce que la règle aurait
  peut-être refusé, et garder le verdict précédent recolle à la valeur courante
  un jugement rendu sur une autre ;
- l'échec est **routé vers le formulaire** (`form.engineErrors`, invariant 38),
  jamais transformé en refus métier ni écrit dans la console.

Une règle qui veut dire quelque chose de son propre échec le fait
explicitement, par `report.error(...)` ou `report.warn(...)` — c'est elle qui
sait si un réseau indisponible doit bloquer la soumission ou seulement
avertir.

Pour une règle qui lit d'autres champs, `Validator<TFields, T>` étend
`IValidator<T>` en le liant à la map : `watch` contraint aux noms de la map,
`this.watched(ctx, name)` typé — le pendant de `Behavior<TFields, T, M>`
(arbitrage 43). `IValidator<T>` reste la base de toute règle, et celle des
validators du cœur, qui n'ont pas de map.

### Util — les fonctions nues
Couvrent les cas courants sans écrire de behavior :

Deux formes pour chacune. Les **fonctions nues**, exportées, prennent le
fetcher en premier argument :

| Fonction nue | Rôle |
|---|---|
| `loadOptions(fetcher, params?)` | charge les options : au montage, sur dépendance, ou à la frappe |
| `lookup(fetcher, params?)` | appelle une API et **écrit** la valeur du champ |
| `prefill(fetcher)` | remplit le champ au montage, verrouillé et `loading`, sans le marquer touché |
| `lockWhile(condition, watch)` | verrouillage conditionnel, y compris inter-champs |
| `hideWhen(watch, predicate)` | émet `invisible` |
| `clearOn(watch)` | vide le champ — valeur et `touched` — quand un champ observé passe d'une valeur à une autre ; de ou vers vide, rien |
| `readOnly()` | émet `readonly` au montage : champ dérivé, lisible, jamais saisi |

Et les **variantes liées à la map**, rendues par `behaviorsFor<TFields>()` —
aucune instance n'est nécessaire, `behaviorsFor(form)` reste possible pour
inférer la map depuis un formulaire —, où tout est inféré : c'est la forme à
privilégier :

| `behaviorsFor<TFields>()` | Rôle |
|---|---|
| `watched(ctx, name)` | la vue **typée** d'un champ observé, pour un behavior ou un validator écrit à la main — même garde que `ctx.watched` |
| `loadOptions({ field, on, watch, debounce, fetch })` | idem, typé |
| `lookup({ field, watch, debounce, fetch })` | idem, typé |
| `suggest({ field, debounce, fetch })` | champ de recherche : suggestions à la frappe, sans verrou |
| `prefill({ field, fetch })` | idem, typé |
| `lockWhile({ watch, when })` · `hideWhen({ watch, when })` | conditions typées sur les champs observés |
| `lockUntilValid({ watch })` | verrouille tant qu'un champ observé porte un constat bloquant |
| `clearOn({ watch })` · `readOnly()` | idem ; `readOnly()` n'a rien à typer, il est là pour que tout vienne du même endroit |

Nouvelle entité : **`FieldArrayController`**, obtenu par `form.array(name)`.
Une ligne est un `FormController` à part entière, identifiée et jamais indexée.

```ts
type InvoiceFields = { customer: string; lines: FieldArray<{ label: string; qty: number }> };

const lines = form.array("lines");
const id = lines.append();                  // rend un identifiant stable
lines.row(id).field("qty").mount();         // exactement l'API d'un formulaire
lines.row(id).field("qty").change(3);
lines.move(0, 1);                           // aucun renommage, donc aucun `watch` cassé
```

---

## 4. Comment un Field rejoint un Form

Le formulaire est déclaré dans un module contextualisé de l'app, et enregistré
une fois — exactement le découpage slice / root reducer / store :

```ts
// examples/react/src/form/car-configuration-form.ts   (≈ une slice)
export const CAR_CONFIGURATION_FORM = "car-configuration";
export const carConfigurationForm = new FormController({ name: CAR_CONFIGURATION_FORM });

// examples/react/src/form/register.ts                 (≈ le root reducer, sans <Provider>)
export const register = new FormRegister<Forms>({ values: [carConfigurationForm] });
export const { formOf, useFieldOf } = hooksForRegister(register);
// sans React, le cœur seul rend le même accesseur : export const { formOf } = register;
```

L'exemple `examples/react` garde la forme explicite `hooksForRegister<Forms>(register)`
sur un registre déclaré sans map : elle compile toujours.

Dans la vue, **aucun composant n'importe une instance de form** : il en nomme
un, et le register — un objet de module, ni provider ni contexte — le résout.

```tsx
<TextField form={CAR_CONFIGURATION_FORM} name="email" label="Email"
           required validator={new EmailValidator()} />
```

Ajouter un champ = ajouter cette ligne. Le module `form` n'est pas touché.

---

## 5. Arbitrages tranchés

| # | Point | Décision | Raison |
|---|---|---|---|
| 1 | Merge des flags | deux natures — exclusive, cumulée | une union plate produit des états impossibles |
| 2 | Qui émet la validité | le Validator seul | invariant 13 ; supprime tout arbitrage entre behaviors |
| 3 | État du Behavior | le Behavior le **retourne**, le Controller le stocke | invariant 2 ; une instance partagée ne fuite pas entre champs |
| 4 | États intermédiaires async | `ctx.push(state)` | un `await` ne retourne rien |
| 5 | Câblage Form ↔ Field | `form.field(name)` — get-or-create | ajouter un champ reste une ligne dans la vue |
| 6 | Résolution du form | par **nom**, via le register, objet de module (`formOf`, et `hooksForRegister` côté React) | aucun composant n'importe un FormController ; un provider React a existé puis a été retiré (#124), faute d'usage |
| 7 | Réactivité inter-champs | `watch: WatchTarget[]` + `DependencyGraph` | invariants 7 et 23 ; `ctx.watched()` **throw** sur un nom non déclaré |
| 8 | Cycles de dépendance | rejetés au wiring | une boucle est une erreur de conception, autant la voir tôt |
| 9 | `hasFlag(...)` | **ET** ; `hasAny(...)` pour le OU | sans le ET, une condition composée retombe sur des booléens — c'est ce qui s'était produit |
| 10 | `required` vs Validator | config déclarative, injectée en option au Validator | invariant 13 : la validité reste au Validator |
| 11 | Champ sans validator | un `DefaultValidator` est attaché d'office | un seul chemin pour la validité, zéro branche `if (validator)` |
| 12 | `isMounted` / `isUnmounted` | dérivés d'un statut à 3 états | deux booléens indépendants peuvent diverger |
| 13 | Type de valeur | `FieldController<T>` générique | permet un `IValidator<File>` ou `<Date>` sans cast |
| 14 | `locked` pendant la soumission | contribué par le Controller | évite que chaque consommateur re-dérive `isLocked \|\| isSubmitting` |
| 15 | `touched` | posé au `change` **et** au `blur` | validation vivante ; `pristine` garde son sens |
| 16 | Écriture programmatique | `ctx.setValue` ne marque pas touché | un prefill n'est pas une interaction utilisateur |
| 17 | Stabilité du snapshot | même référence tant que rien ne change | exigé par `useSyncExternalStore` ; sert l'invariant 22 |
| 18 | Déclenchement d'une dépendance | sur la **valeur** observée, pas sur son état | sinon revalider ou toucher un champ rejoue les lookups qui l'observent |
| 19 | Soumission et travail asynchrone | `submit()` fait partir le différé puis **attend** que plus rien ne soit en vol | toutes les valeurs doivent être posées avant qu'on juge le formulaire |
| 20 | Contexte du Validator | il déclare `watch` et reçoit une vue en lecture | la validation croisée était le seul besoin courant hors d'atteinte ; l'autorité n'est pas déplacée, le juge reçoit des yeux |
| 21 | Forme d'un constat | `{ message, severity, code? }` | le moteur transporte de quoi router, sans jamais décider où afficher |
| 22 | Déclencheurs de dépendance | un nom seul vaut `["value"]` ; `{ field, on }` ouvre le reste | garde l'arbitrage 18 comme défaut, et rend la réaction à l'état possible en la déclarant |
| 23 | Plusieurs validators | un tableau devient un composite, invisible pour l'appelant | promesse déjà faite ici et dans `.CLAUDE.md` ; permet aux erreurs serveur d'être un validator |
| 24 | Affichage vs verdict | le flag `error` du **champ** reste éteint tant qu'on n'a pas touché ; celui du **formulaire** est le verdict | un prefill ne doit pas allumer d'erreur, mais un formulaire prérempli et correct doit être soumettable — réparti sur deux niveaux plutôt que porté par un booléen `isBlocking` |
| 25 | Champs répétables | une ligne **est** un formulaire, identifiée et non indexée | réutilise graphe, validation et soumission ; retirer ou déplacer une ligne ne renomme rien, donc aucun `watch` ne pointe dans le vide |
| 26 | Règle qui casse | constat `unverified` bloquant, plutôt que « valide » ou que l'ancien verdict | déclarer valide laisse passer ce que la règle aurait refusé ; garder l'ancien verdict le recolle à une autre valeur |
| 27 | Surface de lecture | deux fonctions et des flags ; aucun booléen d'état | un booléen dérivé rend le flag facultatif, donc mort — c'est ce qu'avait fait `189b8de` en livrant l'API par flags et son contournement dans le même diff |
| 28 | Flags de l'application | `mark`, `unmark` et le constructeur refusent les mots du moteur | un vocabulaire fermé bloque les besoins qu'on n'a pas prévus ; l'union de flags cumulés ne peut pas se contredire, l'ouvrir est donc sans risque — mais poser `error` ou `loading` par ce chemin publierait un état impossible, d'où la liste privée `BehaviorState.RESERVED_FLAGS` |
| 29 | Verdict d'un champ | `errors` non vide, pas un flag | deux mots voisins — `error` affiché, `blocking` vrai — se confondaient à l'usage ; le verdict est déjà porté par une donnée que la vue lit de toute façon |
| 30 | Verdict d'une liste | comme le formulaire : `valid` / `error`, jamais `pristine` | une liste est un agrégat, pas un champ qu'on touche ; sa validité est ce qui est vrai |
| 31 | Travail en vol du formulaire | les champs **montés**, visibles ou non | la convergence attend un champ masqué ; un champ démonté, personne ne l'attend, et son activité ne redescendrait jamais |
| 32 | Rendre une ou N passes | ce que **cette** passe a ajouté, et rien d'autre (`Pass.added`) — un rejet en rend une, `recover()` les rend toutes | ce qu'elle a ajouté part, ce qu'elle a retiré reste retiré. L'intersection avec son état d'entrée disait la même chose tant qu'une seule passe écrivait ; à deux, elle effaçait ce qu'une sœur **vivante** avait posé depuis. Distinguer « fait durable » de « décoration transitoire » parmi ses propres ajouts n'est toujours pas observable : deux passes au flux identique — `verified`+`locked` d'un côté, `skeleton`+`invisible` de l'autre — exigeraient des issues opposées |
| 33 | Passe supplantée | une génération **par behavior**, capturée par la passe ; une passe plus ancienne n'écrit plus rien — ni tranche, ni valeur, ni options | sans ça, une promesse retombée après coup rasait la tranche qu'on venait de rendre. Par behavior et non par champ : `recover()` passe sur tous les champs montés dès que la convergence expire, et un compteur de champ rendait muet, définitivement, un voisin qui n'avait rien en vol |
| 34 | La dernière parole d'une passe | l'attente d'une passe dure jusqu'à ce qu'elle ait fini de parler : un hook synchrone parle une dernière fois en **poussant**, un hook asynchrone en **retombant** | une attente poussée en cours de route s'éteint donc avec la promesse, sauf si le hook la redéclare en sortie (`return ctx.state.loading()`). L'inverse — la garder par défaut — laissait une réponse périmée occuper le champ à vie, et c'est le cas fréquent ; deviner lequel des deux le behavior voulait est ce qui a coûté douze tours. Un envoi externe a deux façons de le dire, et les deux sont explicites : la redéclarer, ou la rallumer depuis son rappel |
| 35 | Payload vs validité pour un champ masqué | un champ masqué **reste dans le payload** tant qu'il est monté ; la validité et les `errors`, elles, continuent de l'exclure | découpler les deux (Option A) satisfait le besoin d'envoyer la valeur par défaut d'un champ caché — un champ conditionnel prérempli doit partir avec le formulaire — sans réintroduire ce que l'invariant 29 avait fermé : un champ invisible obligatoire ne doit pas bloquer la soumission. `values` itère les montés, `errors`/`validity` restent sur les montés visibles. Pour exclure un champ du payload, on le **démonte** — la visibilité n'est plus que de l'affichage |
| 36 | Où vont les erreurs asynchrones du moteur | **routées vers le formulaire** — un tampon `FormController.engineErrors` que le consommateur **lit** (**hors du snapshot**, sink de validation injecté **au site du catch** via `ValidationContext.reportFailure`), taguées `hook-error` ou `guard-violation` — jamais journalisées | un hook qui rejette, une règle qui casse, une garde violée n'ont personne à qui remonter : la promesse qui les porte n'est attendue par personne. La console est un cul-de-sac non testable et invisible en production. Le canal est **hors du snapshot** parce que `FormView` n'a délibérément pas de souscription (invariant 10), et jamais sur `FieldView`. Le sink est injecté au catch plutôt que porté par `publish`/`ValidatorState`/`equals`, qui n'ont pas à connaître le diagnostic (invariant 26 : un sink de diagnostic n'est pas une mutation d'état). Le discriminant vient d'une `EngineGuardError` typée que les gardes lèvent, classée par `instanceof` : le consommateur sépare un bug de sa logique (`hook-error`) d'un mauvais usage de l'API (`guard-violation`). Le contexte détaché ne porte pas le sink — silence assumé. La surface est **pull**, pas **push** : un accesseur `engineErrors`, aucun abonnement `onEngineError`. Une erreur du moteur est un crash déjà rattrapé (invariant 35) — un enregistrement de diagnostic, pas un événement à traiter en temps réel ; le consommateur le lit quand il a une raison (après un `submit()` refusé, dans un panneau de debug). Un canal d'abonnement rouvrirait une seconde mécanique de souscription à côté de `listen`, par formulaire, pour quelque chose de rare et déjà encaissé. Si un besoin de télémétrie réel apparaît, ce sera un **sink optionnel injecté à la construction** — pas un registre d'abonnés runtime |
| 37 | Un behavior vide un champ déjà touché | `ctx.clear()` vide la valeur **et** rend le champ non touché ; `ctx.setValue(undefined)` garde son sens — écrire sans rien dire de l'interaction | l'arbitrage 16 couvrait l'écriture sur un champ neuf, pas l'effacement d'un champ que l'utilisateur avait déjà rempli : un select dépendant, vidé parce que sa liste change, affichait « requis » pour un effacement que personne n'avait fait — pendant le chargement, et encore après. Le behavior ne pouvait pas l'éviter : `touched` appartient au Controller. Plutôt que de changer le sens de `setValue(undefined)` — un `lookup` qui ne trouve rien écrit `undefined` sans vouloir effacer l'historique du champ —, le contrat gagne un verbe qui dit l'intention. Seul l'**affichage** repart de zéro (arbitrage 24) : le verdict reste rendu, le formulaire ne part pas, et soumettre rallume l'erreur. `loadOptions` s'en sert pour `resetOnReload` |
| 38 | Les échéances de la soumission | chaque étape de `submit()` a son propre `settleTimeout` — la première validation, l'attente (tous ses tours ensemble), et chaque rejugement de ce qui a bougé ; `reset()` pendant une soumission la **supplante** : il rend lui-même verrous et statut, et la soumission, vérifiée entre chaque étape, rend `false` sans plus rien écrire ni soumettre | le rejugement n'avait aucune échéance : une règle qui ne répond plus rendait `submit()` pendu à vie, le formulaire `submitting` et ses champs verrouillés, que `reset()` ne déverrouillait pas (#19). Une échéance unique pour toute la soumission a été écartée : elle change le contrat documenté, et refuse des soumissions qu'une app réglée sur son étape la plus lente laissait passer. Pour la même raison, le rejugement ne prend pas le reste de l'attente, qui peut valoir 0. Sans jeton, une soumission supplantée qui retombe relâchait les verrous de celle qui l'a suivie. La remise à zéro est au **formulaire**, pas au champ : un `field.reset()` seul, pendant que son formulaire soumet, reste verrouillé |
| 39 | `locked` / `readonly` / `submitting` et l'écriture | des flags **d'affichage** : le moteur ne refuse aucune écriture sur un champ qui les porte — `change()` et `update({ value })` passent, même pendant `submit()` ; c'est la vue qui les honore (`disabled`, `readOnly`). Une valeur écrite pendant la soumission, une fois la porte passée, peut donc partir sans avoir été jugée | le moteur décrit, la vue décide (pas d'UI dans le moteur). Refuser `change()` (#21) aurait fait du moteur le gardien d'une saisie qu'il ne voit pas, et forcé à distinguer l'utilisateur du code — `ctx.setValue` autorisé, `change` refusé — pour un cas étroit : un input qui ignore `disabled`, ou du code qui écrit pendant la soumission. Ce risque reste au consommateur, et la doc le dit |
| 40 | `behaviorsFor` sans instance, et une lecture typée pour le code écrit à la main | `behaviorsFor<TFields>()` : le paramètre formulaire devient optionnel, seule la map compte ; le résultat gagne `watched(ctx, name)`, qui rend la vue d'un champ observé typée par la map, depuis un `BehaviorContext` comme depuis un `ValidationContext` | le formulaire n'était lu que pour son type (#37) : exiger une instance forçait un export par formulaire, et interdisait les formulaires produits par une fabrique. Et le contrat d'extension — un `IBehavior` ou un `IValidator` écrit à la main — perdait le typage au premier `ctx.watched(name)`, qui rend `unknown` (#48) : chaque consommateur recréait un cast, là où la règle est zéro `as` hors des ponts documentés. Un seul pont de plus, dans `behaviorsFor.ts`, qui a déjà cette raison d'être. Rendre le formulaire optionnel ouvrait un trou : `behaviorsFor()` nu inférait `FieldsShape` et tous les noms redevenaient `string`, en silence. La map par défaut est donc `MissingFields`, dont l'unique nom de champ est un message : le premier nom utilisé échoue en le citant |
| 41 | `clearOn` et `readOnly` dans le cœur | deux helpers de plus, nus et dans `behaviorsFor` : `clearOn(watch)` vide le champ par `ctx.clear()` quand un champ observé change ; `readOnly()` émet `readonly` au montage | les deux revenaient dans l'exemple, écrits sur `dependsOn` et `ctx.state.readOnly()`, chacun en trois lignes — mais chaque consommateur les réécrivait, et `clearOn` cachait un choix qui ne se devine pas : `ctx.clear()` et non `setValue(undefined)`, pour que le champ reparte non touché et qu'un champ obligatoire n'affiche pas « requis » pour un effacement que l'utilisateur n'a pas fait. Le helper fixe ce choix une fois, et un second que la revue de #87 a fait apparaître : il ne réagit qu'à une dépendance qui **passe d'une valeur à une autre**. De vide à une valeur, c'est un préremplissage qui arrive — un enregistrement chargé en deux temps effaçait ce qu'il venait de poser ; d'une valeur à vide, c'est un `reset()` ou un effacement — et `reset()` remettant les champs à zéro un par un, le dépendant perdait sa valeur initiale selon l'ordre de déclaration (#89 pour le fond). Rien d'autre ne remonte : ce qui est lié à une carte de champs précise reste dans l'application, la fabrique `behaviorsFor<TFields>()` est le seul pont |
| 42 | `Behavior<TFields, T, M>` : la classe de base liée à la map | la map des champs devient le premier paramètre de type de `Behavior` ; la classe déclare les sept hooks (pour `override` et l'autocomplétion), `watch` n'accepte que des noms de la map, et `protected watched(ctx, name)` rend la vue typée pour tout nom de la map — un pont `as` de plus, dans `Behavior.ts`. La map est celle du behavior : rien ne vérifie qu'elle est celle du formulaire qui le reçoit, même limite que `behaviorsFor` | le contrat d'extension est l'écriture à la main, et c'est là que le typage se perdait (#48) : `watch` en `string[]`, `ctx.watched` en `unknown`, et chaque consommateur réimportait `watched` depuis sa fabrique. Restreindre `watched` à ce que `watch` déclare **à la compilation** a été tenté et écarté : le `this` polymorphe ne se résout pas, il aurait fallu répéter la liste en paramètre de type — la garde reste au moteur (invariants 7, 23), comme pour les helpers. Une classe produite par `behaviorsFor` a été écartée aussi : le bas niveau doit venir du cœur, pas d'une fabrique. `IValidator` a le même trou et attend la même réponse |
| 43 | `Validator<TFields, T>` : le validator lié à la map, à côté d'`IValidator<T>` | une sous-classe abstraite d'`IValidator<T>`, dans son fichier : `watch` n'accepte que des noms de la map, `protected watched(ctx, name)` rend la vue typée — même pont `as` que `Behavior.watched` | le pendant de l'arbitrage 42, mais sans casser `IValidator<T>` : plus d'une centaine de sous-classes dans les tests, la doc et l'exemple, et quatre dans le cœur (`Default`, `External`, `Composite`, `Debounced`) qui n'ont **pas** de map — leur imposer un premier paramètre de type aurait été du bruit. Même limite que `Behavior` : la map est celle du validator, rien ne vérifie qu'elle est celle du formulaire qui le reçoit. La symétrie tient quand même : `IBehavior` / `Behavior` d'un côté, `IValidator` / `Validator` de l'autre, le contrat nu et la base typée. Restreindre `watched` à ce que `watch` déclare à la compilation reste écarté, pour la raison de l'arbitrage 42 |
| 44 | Un canal de **failures** sur le champ, à côté des constats | le champ porte `failures` : ce qui a **cassé autour de lui** — un fetch qui rejette dans un behavior, une règle qui lève — avec son origine (`scope`, `source` : le helper, le hook ou la règle, `error`, `at`), et un flag **cumulé** `failed` tant qu'il y en a au moins une. Les helpers `loadOptions`, `lookup`, `prefill` gardent leur traitement (liste vide, valeur laissée, `onError`) **et** consignent la failure par `ctx.reportFailure(error)`, le pendant du `reportFailure` du contexte de validation ; le moteur consigne de même les crashs de hook et de règle qu'il attrape. Une failure est **remplacée** à la réaction suivante de la même source — pour un behavior, une passe de `onMount`, `onChange` ou `onDependencyChanged` qu'il joue, pas un `focus` ni le flush d'un `submit` ; pour une règle, le `handle` suivant, un run périmé ne consignant rien —, effacée au `reset()` et au démontage. Le formulaire les agrège comme il agrège `errors`, sur les champs **montés** (un champ masqué dont la liste a échoué a bien échoué), et porte `failed` à son tour ; `engineErrors` ne change pas : il reçoit toujours les gardes violées et les crashs non attrapés, et rien de ce qu'un helper a géré | trois sortes d'erreurs partageaient un mot : le **constat** d'un validator (`errors`, le verdict), la **faute de conception** (`engineErrors`, `guard-violation`), et l'**échec du code de l'application**, qui n'avait pas de place — un validator qui casse marquait au moins `unverified`, un behavior qui casse ne laissait rien, parce que le helper attrapait et se taisait sans `onError`, et qu'un behavior ne peut pas écrire dans `errors` (invariant 13). Vu dans l'exemple : `listBrands()` qui lève donnait une liste vide, un champ au repos, et aucune trace nulle part. Mettre l'échec dans `errors` aurait fait émettre de la validité par un behavior et bloqué la soumission pour une cause que l'utilisateur ne peut pas corriger en tapant ; le mettre seulement dans `engineErrors` le cachait à la vue, qui ne lit que le snapshot. D'où un canal **à part**, donnée et flag du même mot, hors verdict, dans le snapshot — donc visible de la vue, du debugger, et de tout ce qui écoute le formulaire ou le registre, sans canal d'abonnement nouveau (arbitrage 36 tient). Le remplacement à la passe suivante plutôt qu'à sa fin : un helper qui attrape termine sa passe normalement, effacer à la fin aurait effacé ce qu'il venait de consigner. Le nom : `failures`, pas « incidents » ni « unhandled » — le moteur **a** attrapé, c'est l'application qui n'a pas traité ; `report.fail()` et `reportFailure` disaient déjà ce mot |
| 45 | Le registre typé par la map des formulaires | `FormRegister<TForms extends FormsShape>` : `get`, `require` et le nouveau `formOf` rendent `FormController<TForms[K]>`, et le nom est contraint aux clés de la map. `formOf` est une propriété liée à l'instance, comme `listen`, pour que le module du registre l'exporte une fois (`export const { formOf } = register;`). `FormsShape` vit dans le cœur, à côté du registre, et l'adaptateur React le réexporte. `hooksForRegister(register)` déduit la map du registre, reprend son `formOf` et n'ajoute que `useFieldOf`. Sans paramètre de type, la map par défaut accepte tout nom et rend un `FormController<any>`, comme avant | le typage d'un registre n'a rien à voir avec React (#46) : un formulaire pris par son nom perdait sa map dans le cœur, et seul l'adaptateur la retrouvait, par un `as` qui retypait le formulaire entier. Le registre porte maintenant la map, donc le cœur seul, une vue sans framework comme un composant React, résout un formulaire typé, et le `as` a disparu. Le constructeur ne peut pas déduire les noms des instances qu'il reçoit : la map reste déclarée par l'application, et un nom de la map absent du registre échoue à l'appel de `require`, comme avant. La forme explicite `hooksForRegister<Forms>(register)` sur un registre sans map compile toujours : son `FormController<any>` se range sous `Forms`, ce qui rend le changement non cassant |

---

## 6. Où chaque invariant est tenu

| # | Invariant | Mécanisme |
|---|---|---|
| 1 | Core sans framework | aucun import non relatif dans `packages/form/src` |
| 2 | Contrôleurs source de vérité | `statesByBehavior` vit dans le Controller ; `BehaviorState` immuable |
| 3 | Aucun `useState` miroir | `useField` ne fait que `useSyncExternalStore` |
| 4 | `useSyncExternalStore` | `listen` / `getSnapshot` sont des références stables |
| 5 | Un Field ne modifie que son state | le contexte n'expose que `setValue` / `clear` / `setOptions` du champ courant |
| 6 | Pas de mutation croisée | `watched()` rend un `FieldView` **en lecture seule** |
| 7 | Dépendances déclarées | `watch` déclaré, behaviors **et** validators ; `watched()` throw sur un nom non déclaré, y compris pour un membre de composite |
| 8 | Contextes read-only | `FieldView` et `FormView` n'ont aucune méthode de mutation |
| 9 | Accès global au Form en lecture | `ctx.form` |
| 10 | Pas de subscription globale implicite | `FormView` n'a délibérément **pas** de `subscribe` |
| 11 | Réactivité locale | chaque champ a ses propres listeners |
| 12 | UI states composables | c'est exactement le découpage en axes |
| 13 | Validators déterminent la validité | les Behaviors ne peuvent pas émettre l'axe validité |
| 14 | Behaviors orchestrent les réactions | hooks de cycle de vie + `onDependencyChanged`, déclenché sur les axes **déclarés** — la valeur par défaut (arbitrage 22) |
| 15 | Adapters sans logique métier | `react/` = des hooks (`useField`, `useFieldArray`, `useForm`) et leurs fabriques `hooksFor` / `hooksForRegister`, zéro règle |
| 16 | Pas d'abstraction inutile | pas de couche « Field » séparée du Controller ; utils = fonctions nues |
| 17 | Configuration concise | un objet par behavior ; les dépendances déclarées **sont** ce que reçoit le callback |
| 18 | Behavior atomique ou composite | plusieurs behaviors par champ, chacun sa tranche |
| 19 | Aucun composant propriétaire du state | les composants ne reçoivent qu'un snapshot |
| 20 | Mutations croisées interdites | aucun chemin d'écriture vers un autre champ |
| 21 | Snapshot minimal | `name`, `value`, `ui`, `issues`, `options` — les flags portent le reste, pas de sac fourre-tout `data` |
| 22 | Pas de rerender global | snapshot stable par référence + subscription par champ |
| 23 | Dépendance réactive explicite | idem 7 |
| 24 | FormController pas God Object | `DependencyGraph`, `FormSnapshot`, `FieldController` séparés |
| 25 | Composition plutôt que duplication | `Lifecycle` partagé Form/Field ; utils composés de behaviors |
| 26 | Le Validator lit, n'écrit pas | `ValidationContext` n'a aucune méthode de mutation ; `watched()` throw sur un nom non déclaré |
| 27 | Le moteur ne décide pas de l'affichage | il porte `severity` et `code` ; aucun libellé, aucune couleur, aucun composant |
| 28 | Cumulé ouvert, exclusif fermé | un groupe exclusif ne prend que des valeurs déclarées — l'ouvrir recréerait le `Set` plat et ses états impossibles ; les flags cumulés acceptent ceux de l'application, où l'union ne peut pas se contredire |
| 29 | Masqué vaut absent — pour la validité | `FormSnapshot.contributing` filtre `invisible` et pilote `validity` et `errors` : un champ masqué ne bloque pas la soumission. Le payload, lui, itère `FormSnapshot.inPayload` = les montés, masqués inclus, donc un champ masqué reste dans `values` tant qu'il est monté (arbitrage 35) |
| 30 | Une ligne est un formulaire | `FieldArrayController` compose des `FormController` ; aucun nommage par chemins |
| 31 | Une passe interrompue n'est pas un verdict | une règle qui casse ne rend rien : la valeur est publiée **non vérifiée** et bloque, jamais valide, jamais jugée par le verdict d'une autre saisie |
| 32 | Aucun booléen d'état dans la surface de lecture | `FieldSnapshot`, `FormSnapshot`, `useField()` et `useForm()` n'exposent que `hasFlag` / `hasAny`, les données et les actions |
| 33 | Un groupe exclusif a un vocabulaire fermé | `ValidityFlag` et `ActivityFlag` sont des unions closes ; seuls les flags cumulés acceptent ceux de l'application, et `BehaviorState.RESERVED_FLAGS` s'en dérive au lieu de les recopier |
| 34 | Le démontage n'abandonne rien en vol | `unmount()` neutralise les tranches **et** appelle `validator.abandon()` ; sans quoi un champ démonté restait `loading` pour toujours |
| 35 | Aucun hook ne peut faire dérailler le moteur | les sept hooks passent par `invoke`, la souscription à leur promesse aussi, et `isPromise` ne lève jamais — lire ou appeler `.then` d'un objet piégé ne sort ni de `mount()`, ni de `change()`, ni de `unmount()` |
| 36 | L'activité publiée suit le travail en vol | `Pass { generation, detached, added, wantsLoading }`. La tranche reste **partagée** par behavior — `ctx.state` la rend telle quelle, les helpers en dépendent — mais l'**intention** est par passe : `setSlice` reçoit la passe qui écrit et lui impute ce qui apparaît. L'activité en est **dérivée** — `loading` si et seulement si une passe ouverte la veut —, donc une sœur qui retourne `ctx.state.idle()` ne dit plus que « moi, j'ai fini » ; et `release` ne retire que `added`, donc ce qu'une sœur vivante a posé survit. Deux corollaires payés d'un mutant chacun : une passe retombée qui écrit encore — un rappel externe parle en son nom — **rouvre la sienne**, détachée, au lieu d'en ouvrir une anonyme qui ne saurait plus l'écouter ; et une passe **supplantée** lâche son attente sans rien rendre, ce qu'elle avait posé ayant déjà été effacé par ce qui l'a supplantée |
| 37 | Une intention déclarée n'est pas un écho | `BehaviorState.activityStated` : seul un `loading()` / `idle()` **appelé** vaut intention. `ctx.state` rend la tranche fusionnée, attente comprise : sans ce témoin, un `ctx.state.mark("badge")` posé pendant une attente la revendiquait sans le savoir, et un `push` de marqueur suffisait à la tenir |
| 38 | Le moteur ne loggue jamais | aucun `console.*` dans `packages/form/src` : une erreur de hook — rejet asynchrone, garde du moteur violée, règle qui casse — est **routée** vers le formulaire, taguée `hook-error` ou `guard-violation`. `FieldController` la remet au `FormController` par `host.reportEngineError`, qui la bufferise (borné, vidé au `reset()`) pour lecture par `form.engineErrors` — un tampon, pas un canal d'abonnement (arbitrage 36). La validation route par un sink injecté au site du catch (`ValidationContext.reportFailure`), propagé base → composite → différé ; le contexte détaché ne le porte pas |
| 39 | Vider n'est pas toucher | `BehaviorContext.clear()` remet `touched` à faux avant d'écrire `undefined`, et republie même quand la valeur était déjà vide. `resolveValidity` rend alors `pristine` : le flag `error` s'éteint, `errors` reste. `loadOptions` l'appelle à la place de `setValue(undefined)` quand une dépendance recharge la liste (arbitrage 37) |
| 40 | Un échec n'est pas un verdict, et il ne se tait pas | tout ce qu'un hook ou une règle lève, attrapé par le moteur ou par un helper, finit dans `field.failures` avec son origine, et allume `failed` ; jamais dans `errors`, jamais dans le verdict (invariant 13), jamais avalé. `FieldSnapshot.equals` et `FormSnapshot.equals` comparent les failures, sans quoi une failure ne se propagerait pas |
| 41 | Un formulaire résolu par son nom reste typé | `FormRegister<TForms>` : `get`, `require` et `formOf` rendent `FormController<TForms[K]>`, sans `as` ni dans le cœur ni dans l'adaptateur (arbitrage 45) |

---

## 7. Vérifié dans le navigateur

`examples/react` monte **tous les types de champ dans une seule vue** :
texte, email, textarea, nombre, select, select dépendant, multi-select, radio,
checkbox, fichier, date, heure, datetime, champ conditionnel, champ prefill.

Comportements vérifiés bout en bout : options chargées en API (`loading` +
`locked` au montage puis retour à `idle`), select dépendant rechargé et vidé,
prefill qui remplit sans marquer touché, `invisible` piloté par un flag,
verrouillage inter-champs sans mutation, validation synchrone et asynchrone, et
l'isolation des rendus (taper dans un champ laisse les compteurs des autres
inchangés).

---

## 8. Reste ouvert — à trancher

1. ~~**Noms de champs typés.**~~ Fait. `FormController<TFields>` porte la map,
   `behaviorsFor(form)` et `hooksFor(form)` en dérivent des helpers où tout est
   inféré. Prix assumé : ajouter un champ coûte une ligne dans la map en plus de
   celle dans la vue. En échange, plus aucun `as` côté consommateur, et un nom
   fautif ou du mauvais type ne compile pas.
2. ~~**Champs dynamiques** (field arrays, champs répétés).~~ Fait.
   `form.array(name)` rend un `FieldArrayController` dont chaque ligne est un
   `FormController`. Prix assumé : une ligne se monte et se démonte comme un
   formulaire. En échange, rien n'a été refondu — ni `FieldsShape`, ni
   `FieldNameOf`, ni `DependencyGraph` — et les identifiants stables rendent le
   réordonnancement inoffensif pour les dépendances déclarées.
3. ~~**Debounce.**~~ Fait. Deux mécanismes distincts, parce qu'ils tombent sur
   deux axes différents et qu'aucun ne peut faire le travail de l'autre :
   `DebouncedValidator` diffère un validator (qui *juge* une valeur), `lookup`
   diffère un behavior (qui *écrit* une valeur). `IValidator.flush()` permet au
   FieldController de trancher sans attendre au blur et à la soumission.
4. ~~**Packaging.**~~ Fait. `packages/form` et `packages/react-form` sont deux
   packages publiables, construits par tsup (ESM + `.d.ts`), avec changesets et
   CI. Reste à faire côté compte npm uniquement.
5. ~~**Le repos publié ne suit pas le travail réellement en vol.**~~ Fait.
   L'activité d'un champ n'est plus la dernière écriture d'un behavior mais une
   **dérivée** de ce que ses passes ouvertes veulent, et une restitution ne
   retire que ce que la passe rendue avait ajouté (invariants 36 et 37,
   arbitrages 32 et 34). Une sœur qui réussit n'éteint plus l'attente d'une
   autre, une sœur qui échoue ne défait plus ce qu'une passe vivante a écrit —
   donc un champ masqué ne rentre plus dans le payload et `submit()` n'aboutit
   plus avant convergence. Prix assumé : une passe asynchrone qui pousse
   `loading` puis retombe sans rien dire de l'activité **rend** l'attente ; pour
   la garder, elle la redéclare en sortie.

   Ce qui l'a fermé, après douze tours qui ne l'avaient pas fermé : le filet
   d'abord (`packages/form/test/passes.invariants.test.ts`, 49 paires de formes
   de hooks, deux oracles observables — soumis avant convergence, attente
   fuitée), vérifié **rouge sur le moteur d'avant** avant d'être déclaré vert
   sur celui d'après.

6. **Adapters Angular et Vue.** `packages/angular-form` et `packages/vue-form`
   n'ont encore que leur README : le contrat à implémenter y est décrit.
