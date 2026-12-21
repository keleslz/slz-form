# Commande de véhicule — comportement attendu, champ par champ, et ce que le cœur sait faire

Ce document répond à deux questions, dans cet ordre :

1. **Pour chaque champ** : ce qu'on attend de lui à chaque moment de sa vie, s'il a un validateur, ce qu'il montre à l'écran et par quel behavior, et si ça dépend du mode.
2. **Pour chaque behavior** : est-ce que le cœur sait le faire, est-ce qu'un helper y répond, et si ce helper est ouvert ou si c'est un bricolage de la démo.

Il décrit la démo **telle qu'elle est** (`examples/react/src`), pas telle qu'on la voudrait. Les écarts sont marqués et regroupés en fin de document. Les références `B..` renvoient à la spécification de comportements de la démo (B1–B80).

---

## 1. Les moments de la vie d'un champ

| Moment | Ce qui se passe dans le moteur | Hook de behavior |
|---|---|---|
| **ouverture** | `openOrder(mode, record?)` : `form.reset()` champ par champ dans l'ordre de déclaration, puis `mode` posé, puis l'enregistrement posé champ par champ par `reset(value)` (pristine). Chaque `reset` rejoue le montage du champ. | `onMount` |
| **montage** | le composant du champ apparaît ; le champ entre dans le payload et la validité | `onMount` |
| **saisie** | l'utilisateur change la valeur ; le champ devient `touched` ; ses validateurs jugent ; les champs qui l'observent sont prévenus | `onChange` |
| **dépendance** | un champ observé (`watch`) a changé de valeur, d'activité ou de validité | `onDependencyChanged` |
| **blur / focus** | le champ perd ou prend le focus | `onBlur`, `onFocus` |
| **soumission** | `submit()` touche tout, fait partir les différés, attend l'asynchrone en vol, puis juge | `onSubmit` |
| **réinitialisation** | `resetOrder(mode)` = ouverture sans enregistrement, puis `orderNumber` rejoue son montage | `onMount` |
| **démontage** | le composant disparaît ; le signal de la passe est avorté ; le champ sort du payload | `onUnmount` |

Deux règles à garder en tête en lisant la suite : un champ **masqué** sort de la validité mais reste dans le payload tant qu'il est monté (invariant 29, arbitrage 35) ; un behavior n'écrit **que dans le champ qui le porte**.

---

## 2. Les règles de contexte, transversales

Huit règles expliquent presque tout ce qui est masqué ou verrouillé. Chacune est **un** behavior, posé sur chaque champ concerné.

| Règle | Condition | Champs | Behavior | Helper du cœur | Mode |
|---|---|---|---|---|---|
| web verrouille tout | `channel == web && role != salesManager` | tous les champs métier sauf le financement | `lockOnWeb` | `lockWhile` ✅ | les deux (B17, B18) |
| web verrouille le financement en création seulement | idem `&& mode == create` | `financing`, `monthlyAmount`, `currency` | `lockOnWebInCreate` | `lockWhile` ✅ | création (B18) |
| le stagiaire ne voit que l'essentiel | `role == trainee` | concessionnaire, véhicule, équipe, reprise | `hideForTrainee` | `hideWhen` ✅ | les deux (B14) |
| le web n'a pas de concessionnaire livreur | `channel == web` | les 5 champs concessionnaire | `hideOnWeb` | `hideWhen` ✅ | les deux (B7) |
| une commande livrée n'a plus de financement | `delivered == true \|\| role == trainee` | `financing`, `monthlyAmount`, `currency` | `hideWhenDelivered` | `hideWhen` ✅ | édition en pratique (B11) |
| la note interne est au chef des ventes | `role != salesManager` | `internalNote` | `hideUnlessSalesManager` | `hideWhen` ✅ | les deux |
| la reprise est un toggle | `tradeInEnabled != true` | `tradeIn`, `tradeInPlate` | `hideWithoutTradeIn` | `hideWhen` ✅ | les deux (B10) |
| « livrée » n'a de sens que sur une commande qui existe | `mode != edit` | `delivered` | `hideInCreate` | `hideWhen` ✅ | création |

Ces huit-là sont **propres** : une condition, une liste de champs observés, zéro état. C'est le modèle à montrer dans la doc.

---

## 3. Le graphe : qui fait réagir qui

| Quand ceci change | Ceux-ci réagissent | Effet | Par |
|---|---|---|---|
| `deliveryCountry` | `deliveryRegion`, `currency`, `dealership`, `advisor` | liste rechargée (région, concession, devise : vidés avant ; conseiller : non) | `loadOptions` / `loadOptionsThen` |
| `deliveryCountry` (d'une valeur à une autre) | `postcode`, `deliveryCity`, `plate` | vidés, non touchés | `clearOn` |
| `deliveryCountry` | `postcode`, `plate`, `tradeInPlate` | règle de format rejouée | validateur `watch` |
| `dealerSearch` ou `dealerCodeSearch` (choix) | `dealerName`, `dealerCode`, `dealerAddress`, `deliveryCountry` (création) | valeur écrite depuis l'annuaire ; la dernière recherche modifiée gagne | `lookup` ×2 par cible |
| `orderNumber` | `customerEmail`, `customerPhone`, `customerContact` | préremplis si brouillon connu | `lookup` |
| `orderNumber` (activité) | les 3 champs client | verrouillés pendant la vérification | `lockWhileBusy` ✏️ |
| `brand` | `model` | liste rechargée, vidé ; déverrouillé | `loadOptions`, `lockWhile` |
| `model` | `trim` | liste rechargée ; première par défaut ; figé si unique | `loadOptionsThen` ✏️ |
| `optionPack` (valeur ou activité) | `gps`, `sunroof` | copiés depuis le meta du pack | `copyMeta` ✏️ |
| `version` (valeur ou activité) | `category` | copiée depuis le meta | `copyMeta` ✏️ |
| `advisorSearch` | `advisor` | liste rechargée, débouncée, utilisable pendant | `loadOptions` |
| `financing` | `monthlyAmount` | obligation rejouée | validateur `watch` |
| `tradeIn` | `tradeInPlate` | déverrouillé | `lockWhile` |
| `mode`, `autoNumbering` | `orderNumber` | numéro demandé / verrouillé | `assignOrderNumber` ✏️, `lockOrderNumber` ✏️ |
| `mode`, `orderId` | `orderNumber` (validation), `dealership` (liste) | son propre numéro n'est pas un conflit ; sa concession n'est pas éligible | validateur `watch`, `loadOptions` |

✏️ = écrit à la main dans la démo, voir §5.

---

## 4. Champ par champ

Légende des colonnes : **Attendu** = par moment de vie, seulement ce qui n'est pas évident ; **Validateur** ; **Vue** = les flags que le champ montre et le behavior qui les émet ; **Mode** = ce qui diffère entre création et édition.

### 4.1 Contexte (rendus dans la barre, ou cachés)

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `mode` | caché. **Sans valeur initiale** : posé par `openOrder` après `form.reset()`, pour qu'un champ qui rejoue pendant le reset voie un mode vide, jamais le mauvais (ruse #65). Lu par 11 règles. | — | rien | c'est lui |
| `orderId` | caché, `""` en création, id de l'enregistrement en édition. Lu par la validation du numéro et la liste des concessions. | — | rien | valeur |
| `role` | select statique. Lu par 6 règles de contexte et par le choix PUT/PATCH. | — | options ← `loadRoleOptions` | — |
| `channel` | select statique. Lu par 4 règles. | — | options ← `loadChannelOptions` | — |
| `autoNumbering` | case. Lu à l'ouverture par l'attribution du numéro et par son verrou. | — | rien | sans effet en édition |
| `tradeInEnabled` | case. Lu par la section reprise. | — | rien | — |
| `delivered` | case. Posé depuis l'enregistrement en édition. Lu par la section financement. | — | `invisible` en création ← `hideInCreate` | masqué en création |

### 4.2 Identification

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `orderNumber` | **Ouverture création** : si `autoNumbering`, demandé au serveur, verrouillé pendant l'appel, puis verrouillé une fois attribué ; si l'appel échoue, libre, sans erreur (B23, B52). Une édition ouverte pendant l'attente ne pose rien. **Ouverture édition** : valeur de l'enregistrement, rien n'est demandé. **Saisie** : format puis existence côté serveur ; pendant la vérification les 3 champs client sont figés (B22) ; un brouillon connu les préremplit (B46). **Réinitialiser** : création → nouveau numéro ; édition → vide, rien demandé. **Soumission** : un 422 serveur se rattache au champ (B69). | `OrderNumberValidator` (format `CMD-0000`, puis `taken` ; lit `mode`, `orderId` : son propre numéro n'est pas un conflit, B64) ; en édition enveloppé par `DebouncedWhenValidator` 300 ms (B51) ; `server.orderNumber` (`ExternalValidator`) | `required` ; `loading` + `locked` pendant l'attribution ← `assignOrderNumber` ✏️ ; `locked` une fois attribué, ou en édition sur le web ← `lockOrderNumber` ✏️ ; `locked` ← `lockOnWeb` ; `loading` pendant la vérification ← validateur ; `error` | création : attribution, vérification immédiate. Édition : pas d'attribution, vérification par salve, verrouillé sur le web quel que soit le rôle (B24) |
| `referralCode` | **Rendu en création seulement** (B12) : la vue ne le monte pas en édition, et le payload le lit selon `mode` parce que `useForm()` remonte tout champ déclaré (#64). | — | `locked` ← `lockOnWeb` | absent en édition |

### 4.3 Client

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `customerEmail` | **Saisie du numéro** : prérempli depuis le brouillon retrouvé (debounce 300 ms), sans devenir `touched` ; `undefined` si pas de brouillon, donc pas d'écrasement (B46, B47). **Pendant la vérification du numéro** : verrouillé (B22). **Ouverture édition** : valeur de l'enregistrement. | `EmailValidator` : format, seulement si non vide (B56) | `loading` + `locked` pendant le lookup ← `prefillCustomerEmailFromDraft` ✏️ ; `locked` ← `lockWhileCheckingOrder` ✏️, `lockOnWeb` ; `error` après `touched` (B57) | identique ; en édition le lookup part aussi si le numéro change |
| `customerPhone` | comme l'email ; la valeur chargée est **normalisée** (B59) et le payload envoie la forme normalisée. | `PhoneValidator` : normalisable sinon invalide (B58) | idem | idem |
| `customerContact` | comme l'email. | — | idem | idem |

### 4.4 Livraison

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `deliveryCountry` | **Montage** : liste statique posée par une réaction, comme les autres. **Choix d'un concessionnaire** (création) : le pays suit, debounce 250 ms, et tout le reste suit par le graphe (B36). **Changement** : recharge région, devise, concession, conseiller ; vide code postal, ville, plaque ; rejoue 3 règles de format. | — | `required` ; options ← `loadCountryOptions` ; `loading` + `locked` pendant le lookup ← `lookupCountryFromDealer` ×2 ; `locked` ← `lockInEdit`, `lockOnWeb` | **édition : fixé** (`lockInEdit`), et le lookup renvoie `undefined` en édition |
| `deliveryRegion` | rechargée et vidée quand le pays change. | — | options, `loading` + `locked` ← `loadRegionOptions` ; `locked` ← `lockOnWeb` | — |
| `postcode` | vidé quand le pays **passe d'une valeur à une autre** ; pas quand il arrive sur du vide ni quand il s'efface (arbitrage 41). Format selon le pays (B30). | `PostcodeValidator` (`watch: deliveryCountry`) | `locked` ← `lockOnWeb` ; `error` | — |
| `deliveryCity` | vidé comme le code postal. | — | `locked` ← `lockOnWeb` | — |
| `plate` | vidée comme le code postal. Stockée compacte, affichée formatée, saisie filtrée (B60, B62). Un 422 se rattache au champ. | `PlateValidator` (`watch: deliveryCountry`, motif par pays, tolérant aux deux formes) ; `server.plate` | `locked` ← `lockOnWeb` ; `error` | — |

### 4.5 Concessionnaire livreur (hors enregistrement)

Section témoin : masquée quand `dealerSearch` est `invisible`. Les cinq champs portent `hideForTrainee`, `hideOnWeb`, `lockOnWeb`. **Ouverture édition** : repartent vides, l'enregistrement ne les porte pas.

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `dealerSearch` | **Saisie** : suggestions de l'annuaire par nom, 2 caractères minimum, debounce 250 ms, frappe jamais bloquée (B38, B39). | — | options + `loading` sans `locked` ← `suggestDealers` | — |
| `dealerCodeSearch` | idem par code. | — | idem ← `suggestDealerCodes` | — |
| `dealerName` | **Choix dans l'une ou l'autre recherche** : écrit depuis l'annuaire ; la dernière recherche modifiée gagne (B37). | — | `loading` + `locked` pendant le lookup ← `lookupDealerName` (2 behaviors) | — |
| `dealerCode` | idem. | — | idem ← `lookupDealerCode` | — |
| `dealerAddress` | idem, **jamais saisi** (B15). | — | `readonly` ← `makeReadOnly` ; lookup ← `lookupDealerAddress` | — |

### 4.6 Véhicule

Tous portent `hideForTrainee` et `lockOnWeb`.

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `brand` | liste chargée au montage (B26, B54). | — | `required` ; options, `loading` + `locked` ← `loadBrandOptions` | — |
| `model` | rechargé et vidé quand la marque change (B27) ; verrouillé tant que la marque est vide (B26). | — | `required` ; options ← `loadModelOptions` ; `locked` ← `lockWithoutBrand` | — |
| `trim` | rechargée quand le modèle change ; **première finition par défaut si vide** (B32) ; **figée s'il n'y en a qu'une** (B31). | — | options, `locked` si unique ← `loadTrimOptions` ✏️ | édition : la valeur chargée n'est pas écrasée |
| `optionPack` | liste au montage, le pack entier en meta (B34). | — | options ← `loadPackOptions` | — |
| `gps`, `sunroof` | **copiés depuis le meta du pack choisi**, y compris quand la liste finit de charger après que la valeur a été posée (édition). | — | valeur ← `copyGpsFromPack` / `copySunroofFromPack` ✏️ | — |
| `version` | liste au montage, catégorie en meta (B35). | — | options ← `loadVersionOptions` | — |
| `category` | dérivée de la version, même mécanique que `gps`. | — | valeur ← `deriveCategoryFromVersion` ✏️ | — |
| `vin` | facultatif ; 17 caractères, sans I/O/Q, clé de contrôle ISO 3779 (B61) ; le message dit quoi corriger. | `VinValidator` | `error` ; `maxLength` côté vue | — |

### 4.7 Équipe

Tous portent `hideForTrainee` et `lockOnWeb`.

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `advisorSearch` | texte libre ; c'est le conseiller qui l'observe. | — | rien de plus | — |
| `advisor` | liste distante paginée, rechargée sur la recherche (debounce 300 ms) et le pays ; **utilisable pendant le chargement** ; **la référence courante figure toujours dans la liste** pour que son libellé s'affiche en édition (B42, B44) ; non vidée au rechargement. | `AdvisorActiveValidator` : distant, bloque si inactif même facultatif (B65) | options + `loading` sans `locked` ← `loadAdvisorOptions` ; `error` | édition : `includeId` garantit le libellé |
| `dealership` | liste par pays, **moins la concession ouverte par cette commande** (B43) ; vidée au rechargement. | — | options ← `loadDealershipOptions` ; `locked` ← `lockInEditUnlessSalesManager` | édition : chef des ventes seulement (B19) |

### 4.8 Financement

Section témoin `financing`. Les trois portent `hideWhenDelivered` et `lockOnWebInCreate`.

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `financing` | case ; conditionne l'obligation du montant et la présence du bloc dans le payload. | — | `locked` sur le web en création | édition : reste éditable sur le web (B18) ; c'est le seul bloc du PATCH |
| `monthlyAmount` | **obligatoire si financement coché**, strictement positif. | `MonthlyAmountValidator` (`validateWhenEmpty`, `watch: financing`) | `error` | idem |
| `currency` | liste par pays ; **première devise par défaut si vide** ; **jamais écrasée en édition** (B33). | — | options ← `loadCurrencyOptions` ✏️ | édition : valeur chargée conservée |

### 4.9 Reprise

Section témoin `tradeIn`. Les deux portent `hideForTrainee`, `hideWithoutTradeIn`, `lockOnWeb`.

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `tradeIn` | case ; hors enregistrement, repart vide. | — | — | — |
| `tradeInPlate` | verrouillée tant que la reprise n'est pas cochée ; format du pays de livraison ; formatée/filtrée comme la plaque. | `PlateValidator` (seconde instance) | `locked` ← `lockWithoutTradeIn` ; `error` | — |

### 4.10 Interne

| Champ | Attendu | Validateur | Vue | Mode |
|---|---|---|---|---|
| `internalNote` | **obligatoire quand visible** ; masquée pour tout rôle sauf chef des ventes ; masquée = hors validité mais dans le payload (B63, B71). | `required` (du champ) | `required` ; `invisible` ← `hideUnlessSalesManager` ; `locked` ← `lockOnWeb` | — |

### 4.11 Actions

| Action | Attendu |
|---|---|
| **Créer / Enregistrer** | désactivé si `submitting` ou `error` ; `await submit()` touche tout, fait partir les différés, attend l'asynchrone en vol (B45), juge ; puis **PUT** complet, ou **PATCH** `{ financing }` seul sur le web pour un profil autre que chef des ventes en édition (B18, B73) ; `''` → `null`, téléphone normalisé, `referralCode` selon le mode (B70) ; un 422 se rattache au champ visé (B69) ; en édition, relecture de l'enregistrement (B3) ; le verrou est toujours relâché (B76) ; pas de double envoi (B78). |
| **Réinitialiser** | `resetOrder(mode)` : ouverture sans enregistrement, puis le numéro rejoue son montage une fois le mode posé. Création : nouveau numéro. Édition : vide, aucun numéro demandé. |

---

## 5. Behavior par behavior : le cœur sait-il le faire ?

Verdicts : ✅ helper du cœur utilisé tel quel · ✏️ écrit à la main dans la démo · 🕳️ le cœur ne sait pas, ou le helper est fermé.

### 5.1 Ce qui est propre

| Behavior(s) | Besoin | Helper | Verdict |
|---|---|---|---|
| `hideForTrainee`, `hideOnWeb`, `hideUnlessSalesManager`, `hideWhenDelivered`, `hideWithoutTradeIn`, `hideInCreate` | masquer selon le contexte | `hideWhen({ watch, when })` | ✅ |
| `lockOnWeb`, `lockOnWebInCreate`, `lockInEdit`, `lockInEditUnlessSalesManager`, `lockWithoutBrand`, `lockWithoutTradeIn` | verrouiller selon des valeurs | `lockWhile({ watch, when })` | ✅ |
| `loadBrandOptions`, `loadPackOptions`, `loadVersionOptions`, `loadRoleOptions`, `loadChannelOptions`, `loadCountryOptions` | liste au montage | `loadOptions({ field, fetch })` | ✅ |
| `loadModelOptions`, `loadRegionOptions`, `loadDealershipOptions` | liste dépendante, vidée au rechargement | `loadOptions({ watch })` | ✅ |
| `loadAdvisorOptions` | liste distante débouncée, utilisable pendant, non vidée, avec la référence courante | `loadOptions({ debounce, pending, resetOnReload: false })` + `value` dans les deps | ✅ |
| `suggestDealers`, `suggestDealerCodes` | suggestions sur la frappe | `suggest({ field, debounce, fetch })` | ✅ |
| `lookupDealerName`, `lookupDealerCode`, `lookupDealerAddress`, `lookupCountryFromDealer` | écrire depuis une API quand une source change | `lookup({ field, watch, debounce, fetch })`, **un par source** (D34) | ✅ ; la fabrique `lookupDealerField` et les 4 fichiers one-liner sont de la démo, pas du moteur |
| `clearOnCountryChange` | vider quand le pays passe d'une valeur à une autre | `clearOn({ watch })` | ✅ |
| `makeReadOnly` | champ dérivé jamais saisi | `readOnly()` | ✅ |

### 5.2 Ce qui est écrit à la main, et pourquoi

| Behavior | Besoin | Ce que le cœur n'offre pas | Issue | Le helper **ouvert** qui le couvrirait |
|---|---|---|---|---|
| `assignOrderNumber` | au montage, demander un numéro si `mode == create && autoNumbering && value vide` ; relire `mode` après l'appel ; ne pas écraser | `prefill` n'observe rien, ne relit pas après l'`await`, n'est jamais supplanté. Historique : A1 de la revue #63 → #65. | #65 | **`lookup` couvre déjà tout** : `watch: ["mode", "autoNumbering"]`, le jeton de run jette la réponse d'un run supplanté, et `fetch` reçoit **`value`** (il est dans `Deps`), donc le garde « déjà un numéro » s'écrit `value === undefined`. Reste le flash : voir `when` ci-dessous. |
| `lockOrderNumber` | verrouiller si (création, auto, **valeur posée**) ou (édition, web) | le `lockWhile` typé ne donne à `when` que les champs observés, pas la valeur du champ | #81 | `lockWhile` dont `when` reçoit aussi `value`, comme `lookup` et `loadOptions` (`Deps` au lieu de `WatchedValues`). Une ligne. |
| `lockWhileBusy` (`lockWhileCheckingOrder`) | verrouiller tant qu'un autre champ **travaille** | le `lockWhile` typé n'observe que la valeur ; l'axe `activity` existe dans `watch` mais pas dans le helper | #81 | `lockWhile({ watch: [{ field, on: ["activity"] }], when: (deps) => … })` où `deps` expose les flags du champ observé, pas seulement sa valeur. |
| `copyMeta` (`copyGpsFromPack`, `copySunroofFromPack`, `deriveCategoryFromVersion`) | copier une donnée du **meta de l'option sélectionnée** d'un autre champ, y compris quand sa liste arrive après sa valeur | aucun helper ne lit le meta d'une option voisine ; `lookup` reçoit des valeurs, pas des options | — | soit `Deps` expose l'option sélectionnée des champs observés (`deps.optionPack.meta`), soit un helper `derive({ field, watch, from: (deps) => … })` synchrone, sans pending. Le second est plus simple à lire. |
| `loadOptionsThen` (`loadTrimOptions`, `loadCurrencyOptions`) | décider **une fois la liste connue** : valeur par défaut si vide, verrouiller si option unique | `loadOptions` n'a pas de crochet après chargement ; la démo **réécrit** jeton, signal, pending, erreur | #80 | `loadOptions({ …, then: (deps, options) => state })`, ou un behavior qui observe l'axe **options** d'un voisin, axe qui n'existe pas (`WatchTrigger` = value, validity, activity). La première est fermée mais suffisante ; la seconde est ouverte. |
| `prefillCustomerFromDraft` (×3) | préremplir depuis un brouillon quand le numéro change, en lisant `mode` et `orderId` | `watch` veut dire « lu » **et** « déclencheur » : observer `mode`/`orderId` relancerait les 3 lookups à chaque ouverture. D'où `context()`, qui lit le formulaire hors `watch`, contre la règle de parité, invisible dans le graphe. | D35 | `lookup({ watch, reads })` ou un contexte de formulaire observable hors validité/payload (`form.context`). À trancher : c'est le seul vrai trou de modèle de la liste. |
| `context()` | lire un champ de contexte sans l'observer | idem | D35 | disparaît avec le point précédent. |
| `DebouncedWhenValidator` (`orderNumberRules`) | différer selon le mode | `DebouncedValidator` a un délai fixe | #67 | `DebouncedValidator(inner, { delay: (ctx) => … , watch })`. |
| `lookupDealerField` | un `lookup` par source pour 3 cibles | rien ne manque ; c'est une fabrique de démo | D34 | — ; les 4 fichiers one-liner sont le même sujet que D32. |
| `HiddenField` `mode` sans valeur initiale, `openOrder`, `resetOrder` | le contexte doit exister avant le montage et ne jamais valoir « création » pendant le reset | `reset()` en une passe rejoue `onMount` sur un formulaire à moitié remis ; pas de valeur initiale changeable | #65, #66 | reset en deux passes (valeurs puis montages) et `seed()` : `resetOrder` et la ruse disparaissent. |
| payload par `mode` pour `referralCode` | absent en édition | `useForm()` remonte tout champ déclaré | #64, #28 | `form.mount()` ne remonte que ce qui n'a pas été démonté exprès. |
| `useWitness`, `WitnessedSection` | masquer une section quand un de ses champs est invisible | pas d'abonnement à un champ sans le déclarer | #82 | `useFieldState(name)` lecture seule. |

### 5.3 Un helper manquant, transversal : « ne pars pas »

`lookup`, `prefill` et `loadOptions` poussent leur `pending` **avant** d'appeler `fetch`. Quand `fetch` décide de ne rien faire (`undefined`, liste vide), le champ a quand même été `loading` + `locked` un tick, et tout ce qui observe son activité (`lockWhileBusy`) a clignoté. C'est le rendu inutile d'`assignOrderNumber2`, et c'est le même défaut pour `lookupCountryFromDealer` en édition et pour les 3 préremplissages client sans brouillon.

Le helper ouvert : une garde **`when: (deps) => boolean`** sur les trois helpers asynchrones, évaluée avant le pending, défaut `true`. Même mot que `hideWhen` / `lockWhile`, même forme, rien à apprendre. Avec elle, `assignOrderNumber` devient :

```ts
lookup({
    field: "orderNumber",
    watch: ["mode", "autoNumbering"],
    when: ({ mode, autoNumbering, value }) => mode === "create" && autoNumbering === true && value === undefined,
    fetch: () => nextOrderNumber(),
});
```

sans `context()`, sans flash, avec le garde, et le jeton de run couvre « édition ouverte pendant l'attente ».

---

## 6. Les validateurs

| Validateur | Champ(s) | Lit | État | Verdict |
|---|---|---|---|---|
| `OrderNumberValidator` | `orderNumber` | `mode`, `orderId` | sans état | ✅ règle avec `watch` |
| `DebouncedWhenValidator` | `orderNumber` | `mode` | timer + abonnement | ✏️ #67 |
| `ExternalValidator` ×2 (`server.*`) | `orderNumber`, `plate` | — | reçoit le 422 | ✅ |
| `EmailValidator`, `PhoneValidator`, `VinValidator` | client, VIN | — | sans état | ✅ ; instances dans la vue possibles (D32) |
| `PostcodeValidator`, `PlateValidator` ×2 | livraison, reprise | `deliveryCountry` | sans état | ✅ |
| `MonthlyAmountValidator` | `monthlyAmount` | `financing` | sans état, `validateWhenEmpty` | ✅ « obligatoire si » |
| `AdvisorActiveValidator` | `advisor` | — | distant, `signal` | ✅ |

Rien de bricolé ici, à part le différé contextuel. Les neuf fichiers `*Rules.ts` qui ne font que `new X()` sont le sujet D32.

---

## 7. Bilan : où est le legacy, et par quoi commencer

**Ce qui est sain** : les 8 règles de contexte, les 10 `loadOptions`, les 2 `suggest`, les 8 instances de `lookup`, `clearOn`, `readOnly`, 8 validateurs sur 9. Soit 30 behaviors nommés sur 41 qui sont un helper du cœur posé tel quel. Le modèle tient.

**Ce qui est du bricolage, par ordre de coût de maintenance** :

1. **`context()` et la double signification de `watch`** (D35) : seul vrai trou de modèle. Tant qu'il n'est pas tranché, `prefillCustomerFromDraft` et `assignOrderNumber` resteront illisibles pour quelqu'un qui ne connaît pas l'histoire.
2. **Pas de garde `when` sur les helpers asynchrones** (§5.3) : c'est ce qui force à écrire à la main dès qu'un appel est conditionnel, et ce qui produit les rendus inutiles.
3. **Le `lockWhile` typé trop fermé** (#81) : ni la valeur du champ, ni l'activité d'un voisin. Deux behaviors à la main pour ça.
4. **Pas de crochet après chargement** (#80) : `loadOptionsThen` réécrit 40 lignes du cœur dans la démo, jeton et signal compris. C'est le genre de copie qui diverge.
5. **`copyMeta`** : pas d'issue, mais trois behaviors dessus et aucun helper qui lise un meta voisin.
6. **`reset()` en une passe et pas de `seed()`** (#65, #66) : la ruse `mode` sans valeur initiale, `resetOrder`, l'ordre de déclaration qui porte du sens. C'est ce qui rend le comportement du numéro dépendant d'un ordre que rien ne vérifie.
7. **Le délai fixe du différé** (#67), **`useForm()` qui remonte tout** (#64), **le témoin** (#82) : réels mais localisés.

**Ce que je ne toucherais pas** : les `lookup` par source et leur spread (D34), les sections témoins, les 8 règles de contexte. Et je n'ajouterais aucun helper au cœur qui ne soit pas sur cette liste : chaque entrée ci-dessus est un trou constaté sur deux behaviors ou plus, pas un cas.
