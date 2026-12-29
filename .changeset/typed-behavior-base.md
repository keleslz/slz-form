---
"core-slz-form": minor
---

`Behavior<TFields, T, M>` : la classe de base d'un behavior écrit à la main est
liée à la carte des champs, comme les helpers de `behaviorsFor`.

- La carte devient le **premier** paramètre de type : `class X extends
  Behavior<OrderFields, string>`. `Behavior<string>` et `extends Behavior` sans
  argument ne compilent plus, il faut lui donner sa carte.
- `watch` n'accepte que des noms de la carte ; redéclarez-le comme champ de
  classe, `as const` ou annoté.
- `this.watched(ctx, name)` rend la vue d'un champ de la carte **typée**,
  depuis un `BehaviorContext` comme depuis un `ValidationContext` ; le moteur
  exige toujours, à l'exécution, que le nom figure dans `watch`.
- Les sept hooks sont déclarés sur la classe : `override onMount(...)` compile,
  et l'éditeur les propose.

Lire un champ que `watch` ne déclare pas reste une garde du moteur à
l'exécution, routée vers `form.engineErrors`.
