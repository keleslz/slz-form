# Lire cet exemple

Un formulaire de commande de véhicule, écrit deux fois avec le même balisage :
une fois avec slz-form, une fois à la main en React. Les deux onglets se
comparent champ par champ, et `e2e/same-behaviour.mjs` vérifie qu'ils se
comportent pareil.

## Par où commencer

Pour comprendre slz-form, quatre fichiers suffisent, dans cet ordre :

1. `form/fields.ts` — la carte des champs : noms, types de valeur, contexte.
2. `page/with-slz/index.tsx` — la page entière : contexte, 33 champs, actions.
   Chaque champ déclare ses règles et ses réactions en props,
   `validator={…}` et `behaviors={[…]}`.
3. `form/behavior/hideOnWeb.ts` — une réaction : observe des champs, pose un
   flag. Les autres se lisent pareil, leur nom dit ce qu'elles font.
4. `form/validator/PostcodeValidator.ts` — un validateur : une classe, une
   règle, un message.

Puis `page/without-slz/index.tsx`, la même page sans moteur, pour mesurer l'écart.

## Les dossiers

- `page/index.tsx` — la coquille : deux onglets, et le choix de la commande.
  `create` ouvre une commande vide ; un id charge l'enregistrement par la
  fausse API et monte la page avec lui, déjà rempli. Les deux implémentations
  reçoivent exactement la même chose.
- `page/with-slz/` — l'onglet **avec** slz-form. `index.tsx` est la page ;
  `field/` ses composants de champ, ceux qui parlent au moteur (voir
  ci-dessous) ; `OrderActions`, `OrderDebug`.
- `page/without-slz/` — l'onglet **sans** slz-form, écrit à la main avec `useState`.
  `index.tsx` est la page ; `field/` ses composants de champ, qui reçoivent
  une vue calculée par le hook `useVehicleOrder` et affichent des booléens.
  Il n'importe rien du moteur.
- `form/` — la commande côté slz-form : le formulaire, sa carte, les
  réactions, les règles. Voir `form/README.md`.
- `component/` — ce qui est partagé par les deux onglets et ne connaît ni le
  moteur ni le formulaire : l'enveloppe d'un champ, les onglets, l'inspecteur.
- `api/` — une fausse API en mémoire, avec latence. À ignorer.
- `formatter/` — les fonctions de format partagées (plaque, téléphone).

## Les composants de champ slz-form : un nom de formulaire, un nom de champ

Un composant de `page/with-slz/field/` ne sait rien d'un formulaire en particulier.
Il reçoit **le nom du formulaire** et **le nom du champ**, retrouve le
formulaire dans le registre (`form/register.ts`), y déclare le champ avec ce
qu'il reçoit en props — `required`, `initialValue`, `validator`, `behaviors` —
puis rend un contrôle natif en lisant des flags (`hasFlag`, `hasAny`) :

```tsx
<TextField form="vehicle-order" name="postcode" label="Code postal"
    validator={new PostcodeValidator()} behaviors={[lockOnWeb, clearOnCountryChange]} />
```

Le champ sait à quel formulaire il appartient parce qu'on le lui dit, et c'est
tout. Pas de provider, pas de contexte React : le registre est un objet de
module, et `useFieldOf` le lit.

Le typage vient de `form/Forms.ts` : `form` est contraint aux noms déclarés,
`name` aux champs de **ce** formulaire et au type de valeur du composant.
`<TextField form="vehicle-order" name="nope" />` ne compile pas,
`<NumberField form="vehicle-order" name="plate" />` non plus. `HiddenField` est
réservé aux champs que `HiddenFields` lui attribue, et les autres composants les
refusent.

`formOf` et `useFieldOf` viennent de l'adaptateur : `hooksForRegister<Forms>(register)`
les lie une fois au registre et à la map des formulaires, dans `form/register.ts`.
Le pont entre le registre, qui rend un `FormController<any>`, et la map typée est
dans l'adaptateur, pas dans l'exemple : il n'y a plus aucun `as` ici.

Un composant de champ ne s'abonne qu'à son contrôleur. Un autre champ qui
change ne le fait pas rendre ; une réaction qui rejoue sur un champ observé
sans rien modifier non plus, le moteur comparant les snapshots avant d'émettre.
Les compteurs `↻` à droite de chaque champ le montrent. Seules la barre
d'actions et l'inspecteur lisent le formulaire entier.

## Le même balisage des deux côtés

Les champs des deux onglets rendent le même `<input>`, le même `<select>`,
dans la même `OutlinedFieldShell`. Rien ne l'impose dans le code : c'est le
script e2e qui le vérifie, étape par étape. La seule chose qui diffère entre
les deux onglets, c'est la façon de tenir l'état.
