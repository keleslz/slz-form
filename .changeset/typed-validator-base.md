---
"core-slz-form": minor
---

`Validator<TFields, T>` : un validator lié à la carte des champs, à côté
d'`IValidator<T>` qui ne change pas.

- `class X extends Validator<OrderFields, string>` : `watch` n'accepte que des
  noms de la carte, redéclaré comme champ de classe, `as const` ou annoté.
- `this.watched(ctx, name)` rend la vue d'un champ de la carte **typée** ; le
  moteur exige toujours, à l'exécution, que le nom figure dans `watch`.

C'est le pendant de `Behavior<TFields, T, M>`. `IValidator<T>` reste la base
de toute règle, dont celles du cœur, qui n'ont pas de carte.
