---
name: slz-form-api
description: Règles de conception de l'API publique de slz-form. À charger avant toute modification de packages/form ou packages/react-form — ajout ou changement d'un behavior, d'un validator, d'un flag, d'un hook, d'une signature exportée — et avant de répondre à « comment fait-on X avec slz-form ? ». Contient les hard rules non négociables sur la simplicité de l'API, l'extensibilité par behavior et validator, et la séparation stricte entre le moteur agnostique et l'UI.
---

# Concevoir l'API de slz-form

## Hard rules

Elles ne se négocient pas. Une proposition qui en viole une est à réécrire, pas
à justifier.

### 1. L'API publique reste simple

- **Un objet de configuration par behavior.** Jamais de paramètres positionnels
  multiples, jamais de sous-objets imbriqués au-delà d'un niveau.
- Le nom du champ, ce qu'il observe, ce qu'il valide, comment il réagit : ça
  tient dans un objet plat et lisible.
- Une option nouvelle doit avoir un **défaut qui rend son absence invisible**.
- Devant le choix entre une option de plus sur un helper existant et un helper
  dédié au cas réel, prendre le helper dédié : `lockUntilValid({ watch })` bat
  `lockWhile({ watch, on, when })`.

### 2. Tout comportement s'exprime par un behavior et/ou un validator

C'est la raison d'être de la lib. Si un besoin exige de modifier le cœur, alors
**c'est le contrat d'extension qui est en défaut** — pas un cas particulier à
câbler en dur.

Devant un besoin non couvert, la question n'est jamais « où ajouter ce cas ? »
mais « quel trou du contrat d'extension l'empêche ? ».

### 3. On n'ajoute jamais un accesseur dérivé d'un flag

Pas de `isVisible`, pas de `isLoading`, pas de `showError`. La surface de lecture
d'un champ comme d'un formulaire, ce sont **`hasFlag` / `hasAny`, les données et
les actions** — rien d'autre (invariant 32).

Un besoin de `isX` ne signale jamais un accesseur manquant : il signale **un flag
manquant, ou un mot mal choisi**. C'est l'erreur de `189b8de`, qui a livré l'API
par flags *et* ses sept booléens dans le même diff — l'échappatoire est devenue
la norme, et l'API par flags est morte à l'usage.

### 4. Tout est composite

Plusieurs behaviors et plusieurs validators par champ, chacun gardant sa tranche
d'état ou ses règles. Aucune API ne doit supposer qu'il n'y en a qu'un.

### 5. Parité avec React nu

**Rien de ce qui est faisable avec `useState` et un `useEffect` ne doit être
impossible avec la lib.** C'est le critère d'acceptation, et il se vérifie :
`packages/form/test/parity.test.ts` reprend chaque cas et le réécrit avec un
behavior ou un validator.

Contrainte de ce fichier de test, qui est le cœur de la règle : **aucun cas ne
capture le `FormController` par closure.** Tout passe par `ctx`. Un cas qui
n'y arrive qu'en capturant le formulaire n'est pas couvert — il est contourné,
et le contournement contredit les invariants affichés par le projet.

### 6. Aucune UI/UX dans le moteur

- Le moteur transporte `code` et `severity`. Il ne décide **jamais** où ni
  comment afficher : snackbar, sous le champ, ou nulle part, c'est la vue.
- Il ne connaît ni skeleton, ni spinner, ni couleur, ni libellé.
- `packages/form/src` : **aucun import non relatif**. Pas de DOM, pas de
  framework. Les seuls globaux sont ceux que tout hôte JavaScript fournit :
  `setTimeout`/`clearTimeout`, `AbortController`, `Date.now`.
- **Le moteur ne loggue jamais** (invariant 38) : `grep -rn "console\."
  packages/form/src` doit rester vide. Une erreur qu'on ne peut pas propager —
  un hook asynchrone qui rejette, une garde violée, une règle qui casse — est
  **routée** vers le formulaire, lisible par `form.engineErrors`, taguée
  `hook-error` ou `guard-violation`. Le diagnostic se lit là, pas dans la
  console — une surface **pull** (un accesseur), pas un abonnement : l'erreur est
  un crash déjà rattrapé, un enregistrement, pas un événement à traiter en temps
  réel. Seul angle mort assumé : un validator appelé **hors** d'un formulaire
  (contexte détaché) n'a nulle part où router et se tait.
- Un adapter (`packages/react-form`) est un pont, pas un endroit où mettre des
  règles.

### 7. Zéro `as` dans le code consommateur

Le narrowing tient de bout en bout : nom de champ contraint à la map, valeur
inférée, `meta` inféré depuis le callback API.

Le typage n'est relâché qu'aux **ponts génériques**, tous documentés sur place,
et pour la même raison : le helper lié au formulaire a déjà vérifié ce que la
fonction générique ne voit plus.

- `packages/react-form/src/useField.ts` et `useFieldArray.ts` — `hooksFor` a
  contraint le nom, la fonction sous-jacente ne voit plus la map.
- `packages/form/src/form/FormRegister.ts` — pas un `as` : le registre range
  des `FormController<any>` et les rend sous `TForms[K]`, la map que
  l'application a déclarée pour ce nom. `require` ne vérifie que le nom, à
  l'appel. Même genre de relâchement que `AnyUiFlag`. Le pont de
  `hooksForRegister.ts`, qui retypait un formulaire entier, a disparu avec #46 :
  `formOf` est celui du registre.
- `packages/form/src/util/behaviorsFor.ts` — même pont, côté behaviors : la
  fonction générique a déjà vérifié le nom et le type, le behavior produit ne
  les voit plus.
- `packages/form/src/behavior/Behavior.ts` — `this.watched(ctx, name)` de la
  classe de base : le nom est contraint à la map par `K`, la vue que rend le
  contexte ne l'est pas. Même pont que `behaviorsFor().watched`, porté par la
  classe pour l'écriture de bas niveau.
- `packages/form/src/validator/Validator.ts` — même pont, côté validation :
  `this.watched(ctx, name)` du validator lié à la map.
- `packages/form/src/form/FormController.ts` — `field()` et `array()` font le
  pont entre la map typée et les contrôleurs génériques.
- `packages/form/src/field/FieldController.ts` et `validator/IValidator.ts` —
  la valeur est passée à `validate` après que la classe de base a vérifié
  qu'elle n'est pas vide.
- `packages/form/src/state/UiState.ts` et `state/BehaviorState.ts` — `AnyUiFlag`
  est `UiFlag | (string & {})` : les flags du moteur restent proposés à
  l'autocomplétion, et ceux de l'application passent. Ce n'est pas un `as`, mais
  c'est le même genre de relâchement, et il est ici pour la même raison.

**Cette liste est limitative.** Un `as` ailleurs est un défaut de conception des
types, pas une commodité — et jamais dans le code consommateur. Quand on en
ajoute un, on l'ajoute ici, avec sa raison.

### 8. Lire `docs/MODEL.md` avant, le mettre à jour après

Avant d'implémenter : lire les invariants et les arbitrages, pour savoir lequel
on s'apprête à toucher.
Après : consigner ce qui a changé — un arbitrage nouveau va dans §5, un
invariant nouveau **en fin** de la table du §6.

### 9. Les messages de commit sont en **anglais**

Titre et corps. C'est la seule chose du dépôt qui l'est : la documentation, les
commentaires du code et les échanges restent en français. Un historique se lit
par des gens qui n'ont pas forcément le français, et il est la seule partie du
travail qu'on ne peut pas réécrire après coup.

Ça vaut aussi pour les titres et descriptions de pull request.

### 10. Ne jamais renuméroter les invariants

Le code les référence par numéro (`FieldController.ts:35` — « invariants 2, 5,
6 »). On **ajoute** à la fin. On ne réordonne pas, on n'insère pas.

---

## Le modèle, en bref

### Les flags, et les deux fonctions

| Flag | Nature | Qui l'émet |
|---|---|---|
| `pristine` · `valid` · `error` | **s'excluent** | le Validator, **seul** |
| `idle` · `loading` | **s'excluent** | Behaviors + Validator |
| `locked` · `readonly` · `invisible` | s'additionnent | Behaviors + Controller + vue |
| `required` · `touched` · `focused` · `mounted` · `submitting` · `failed` | s'additionnent | le Controller |
| *ceux de l'application* | s'additionnent | Behaviors — `mark` / `unmark` |

Au formulaire, les mêmes mots : `valid` · `error` (exclusifs — c'est le verdict),
`idle` · `submitting` · `submitted` (exclusifs), `loading` et `touched`.

La lecture, ce sont **deux fonctions** : `hasFlag(...)` est le **ET**,
`hasAny(...)` le **OU**. Elles sont identiques au champ et au formulaire.

Une union plate produirait `pristine` + `error`, qui n'est pas un état. D'où les
deux natures, et le sens précis du retrait d'un flag : on remplace dans un groupe
exclusif, on cesse d'émettre ailleurs — l'absence vaut défaut.

**Cumulé ouvert, exclusif fermé.** Ajouter une valeur à un groupe exclusif est
légitime (c'est ainsi que `readonly` est arrivé) ; **l'ouvrir à des flags libres
ne l'est pas**, ça recrée le `Set` plat que le modèle existe pour écarter. Côté
cumulé au contraire, deux behaviors s'additionnent sans pouvoir se contredire :
l'application y déclare ses propres flags, et c'est ce qui rend exprimables les
besoins qu'on n'a pas prévus.

### Qui fait quoi

- **Behavior** — *réagit*. Écrit sa valeur, publie ses options, émet activité et
  disponibilité. Ne décide **jamais** de la validité.
- **Validator** — *juge*. Seule autorité sur la validité. Déclare `watch` pour
  lire d'autres champs, produit des constats portant `severity` et `code`.

Le partage des rôles tient parce que le juge a des **yeux**
(`ValidationContext` : `watch` déclaré, lecture seule) et une **sonnette** —
`IValidator.requestRevalidation()`, `protected`, qu'un validator déclenche
quand son verdict peut changer sans que la valeur bouge (`ExternalValidator`).
Un changement de dépendance déclarée le rejoue aussi, automatiquement.

Ne pas donner l'axe validité aux behaviors pour « simplifier » : c'est ce qui
rend les flags dignes de confiance.

### Une passe interrompue n'est pas un verdict

C'est la sémantique qui a le plus régressé au cours du développement, à chaque
fois par le même raccourci : *la passe s'est terminée, donc j'ai un verdict.*
Faux dès qu'une règle casse.

Trois cas, et un seul est correct :

| La passe | Ce qu'on publie |
|---|---|
| complète | le verdict, `valid` ou `error` |
| interrompue, avec un refus | ce refus — il vient d'une règle qui a conclu |
| interrompue, sans refus | **`unverified`, bloquant** — surtout pas `valid`, surtout pas le verdict précédent |

Ne jamais « garder le dernier verdict connu » : il a été rendu sur une **autre
valeur**. Ne jamais conclure `valid` d'une absence de refus quand une règle n'a
pas pu se prononcer.

Toute modification de `IValidator.publish`, de `CompositeValidator.validate` ou
de `DebouncedValidator.validate` commence par un test dans `review-9.test.ts`,
qui couvre les quatre écritures — règle nue, composée, différée, différée et
composée. Elles doivent se comporter **identiquement** : c'est là que les
divergences se sont logées à répétition.

### L'affichage n'est pas le verdict

- Au **champ**, `error` est ce qu'on **affiche** : éteint tant que le champ n'a
  pas été touché, pour qu'un prefill n'allume pas d'erreur.
- Au **formulaire**, `error` est ce qui est **vrai** : un formulaire prérempli et
  faux ne part pas, même si aucun champ ne s'allume.
- Le verdict d'un champ pris isolément, c'est **`errors` non vide**. Il n'a
  volontairement pas de flag : `error` et un `blocking` voisin se confondaient à
  l'usage, et le verdict est déjà porté par une donnée que la vue lit de toute
  façon.

Ne pas les confondre, et ne pas « corriger » l'un en cassant l'autre : c'est
l'arbitrage 24, et il tient par cette répartition sur deux niveaux.

### Une ligne est un formulaire

Les champs répétables n'ont pas de nommage par chemins. Une ligne est un
`FormController`, identifiée et jamais indexée. Retirer ou déplacer une ligne ne
renomme rien, donc aucun `watch` ne se met à pointer dans le vide.

---

## Réflexes

**Avant d'ajouter quoi que ce soit au cœur**, se demander : est-ce que ça
s'écrit avec un behavior ou un validator ? Si oui, ça n'a rien à faire dans le
moteur. Si non, quel trou du contrat l'empêche ?

**Un nouveau cas d'usage** commence par un test dans `parity.test.ts`, écrit
sans capturer le `FormController`. S'il ne passe pas, le manque est identifié
avant d'avoir écrit une ligne de moteur.

**Une correction de bug** commence par un test dans `regressions.test.ts`.

**Vérifier, toujours dans cet ordre :**

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

puis le bout en bout, qui doit rester vert **sans modifier la démo** — c'est la
preuve qu'un changement est non cassant :

```bash
cd examples/react && npx vite preview --port 4173 &
BASE_URL=http://localhost:4173 npm run test:e2e -w examples/react
```

### Rendre l'attente d'un behavior

Douze tours de revue d'affilée y ont trouvé un bloquant, toujours le même
symptôme : un champ obligatoire reste masqué après un échec, sort du payload, et
le formulaire part vide en se croyant valide.

> **Note (règle payload changée).** Les phrases de cette section qui posent
> « un champ masqué **sort du payload** » comme le comportement correct
> décrivent l'**ancienne** règle. Depuis l'arbitrage 35, un champ masqué **reste
> dans le payload** tant qu'il est monté (`values` itère les montés) ; seule la
> **validité** continue de l'exclure. La leçon des passes ci-dessous — l'activité
> publiée est ce que les passes ouvertes veulent, l'attente suit le travail
> réellement en vol — est, elle, **inchangée** : ne pas la réécrire. Ce qui a
> bougé, c'est la seule règle « masqué ⇒ hors payload », pas la mécanique des
> passes.

La cause, une fois nommée : la tranche d'état est **partagée** par behavior —
`ctx.state` la rend telle quelle, et les helpers en dépendent — pendant que le
travail, lui, est **par passe**. Toutes les tentatives qui ont échoué cherchaient
à deviner, depuis cette tranche partagée, ce qu'une passe avait voulu.

Trois règles, et elles se tiennent :

1. **L'activité est dérivée** : le behavior est `loading` si et seulement si une
   passe ouverte la veut. Une sœur qui retourne `ctx.state.idle()` ne dit plus
   que « moi, j'ai fini ».
2. **On rend ce que la passe a ajouté** (`Pass.added`), et rien d'autre. Ce
   qu'elle a retiré reste retiré ; ce qu'une autre a posé survit.
3. **Une intention se déclare** : seul un `loading()` / `idle()` appelé compte
   (`BehaviorState.activityStated`). Poser un marqueur pendant une attente n'est
   pas la revendiquer.

Et la question qui n'a pas de réponse déductible — *une passe qui retombe
tient-elle encore l'attente ?* — est **rendue au behavior** : sa dernière parole
tranche. Un hook synchrone parle une dernière fois en poussant, un hook
asynchrone en retombant ; pour garder l'attente au-delà, il la redéclare en
sortie (`return ctx.state.loading()`), ou la rallume depuis son rappel externe.

Ce qui a échoué, et pourquoi, pour ne pas y revenir :

| Tentative | Ce qu'elle casse |
|---|---|
| remettre `BehaviorState.neutral` | efface un fait posé au montage, que `onMount` ne rejouera pas |
| restaurer l'état d'entrée tel quel | ressuscite un flag que le behavior venait de retirer |
| indexer la référence sur le passage à `loading` | rate tout behavior qui pousse un état sans `loading` |
| une référence partagée par behavior | deux auteurs et deux comptabilités qui se contredisent |
| fermer une passe en regardant l'activité du **behavior** | `run` en dispatche une par behavior : chaque `focus` ou `blur` pendant un appel en laisse une ouverte, et `recover()` rend contre elle |
| n'ouvrir de passe que depuis un hook | un `ctx.push` d'abonnement allume `loading` hors de tout hook : sans référence, `recover()` ne rend rien |
| déduire « une sœur travaille » du **nombre** de passes ouvertes | une passe ouverte n'est pas une passe en vol : `release` publiait un `loading` que personne n'éteindrait, et le champ restait occupé à vie |
| deviner l'écrivain (« la dernière passe ouverte ») | faux dès qu'une passe sœur s'ouvre après celle qui écrit — un `blur` suffit : le voisin devient titulaire, et le vrai travailleur ne l'est pas |
| distinguer « fait durable » et « décoration » par la position d'un `await` | indécidable : deux passes au flux identique, `verified`+`locked` d'un côté, `skeleton`+`invisible` de l'autre, exigeraient des issues opposées |
| lire une transition d'activité, ou un nombre de passes, pour savoir qui tient l'attente | la passe le dit — chaque relecture par un proxy a coûté un tour de revue |
| un seul booléen pour « qui tient la référence » et « quelqu'un travaille » | les deux questions n'ont pas la même arité — mais elles disparaissent toutes les deux dès que l'activité est dérivée de l'intention des passes |
| ne rendre qu'une passe quand `recover()` les abandonne toutes | ce qu'une autre avait posé restait — champ masqué à vie, hors payload, formulaire déclaré valide |
| réadopter une attente laissée orpheline par une passe retombée | il n'y a pas d'orpheline à réadopter : une attente est voulue par une passe ouverte, ou elle n'est pas |
| refuser le retour au repos tant qu'une attente détachée est en vol | la passe détachée n'étant fermée **que** par ce retour au repos, la garde s'auto-bloque — quatre suites se sont mises à pendre |
| ouvrir une passe **anonyme** pour l'attente d'un rappel externe | elle lui donne une référence mais lui retire la parole : le même rappel disant `idle` n'a toujours pas de passe ouverte, donc l'attente qu'il vient d'éteindre reste allumée jusqu'à la soumission. C'est **sa** passe qui rouvre, détachée |
| rendre une passe **supplantée** comme on rend une passe abandonnée | ce qu'elle avait posé a déjà été effacé par ce qui l'a supplantée : son `added` désigne maintenant les flags d'autrui, et `reset()` perdait le fait que le remontage venait de reposer. Une passe supplantée **lâche** son attente, elle ne rend rien |
| garder l'attente d'une passe asynchrone qui retombe sans rien dire | une réponse périmée occupe le champ à vie ; c'est le cas fréquent, et il n'a aucun moyen de se signaler |
| l'éteindre **aussi** quand la passe la redéclare en sortie | la même ligne dirait deux choses selon qu'elle est écrite avant ou après un `await` |

La règle qui ferme la classe, et qu'il faut vérifier à chaque modification :
**l'attente publiée est ce que les passes ouvertes veulent, et une restitution
ne retire que ce que la passe rendue a ajouté.** L'écrivain ne se déduit pas :
`setSlice` reçoit la passe qui écrit.

Toute modification de `dispatch`, `setSlice`, `settle`, `release` ou `recover`
commence par un test dans `flags.test.ts`, et se vérifie avec **deux passes
ouvertes en même temps** : c'est la configuration où toutes les tentatives
précédentes ont cédé. Le filet de bout en bout est
`packages/form/test/passes.invariants.test.ts` — il croise des formes de hooks
et n'observe que ce qu'un consommateur voit (payload à la soumission, attente
fuitée). Écrire le filet **avant** le correctif, et vérifier qu'il est rouge sur
le moteur d'avant, est ce qui a fini par fermer la classe.

## Pièges déjà rencontrés

- **`watch` est un champ de classe**, pas un accesseur. `override get watch()`
  dans une sous-classe de `Behavior` ou d'`IValidator` est **silencieusement
  masqué** par le champ de la base : le behavior ne reçoit jamais
  `onDependencyChanged`, sans la moindre erreur. Assigner dans le constructeur,
  ou redéclarer le champ.
- **Les getters d'un littéral d'objet** doivent capturer l'instance
  (`const field = this`), sinon `this` n'est pas le contrôleur.
- **Les règles d'un validator ne tournent pas sur une valeur vide**, sauf
  `validateWhenEmpty`. Une règle qui décide elle-même de l'obligation doit le
  déclarer.
- **`FormSnapshot.equals` et `FieldSnapshot.equals` gouvernent la republication.**
  Ajouter un champ au snapshot sans l'ajouter à `equals`, c'est un état qui ne
  se propage jamais.
- **`erasableSyntaxOnly`** interdit `enum` et les paramètres-propriétés de
  constructeur. **`verbatimModuleSyntax`** impose `import type`.
