---
"core-slz-form": minor
"react-slz-form": minor
---

Un canal de **failures** sur le champ, à côté des constats : ce qui a cassé
autour de lui sans que sa valeur soit fausse.

- `field.failures` et `form.failures` (indexées par champ), chaque failure avec
  `scope`, `hook`, `source`, `error`, `at` ; un flag cumulé **`failed`** au champ
  et au formulaire tant qu'il y en a au moins une. Jamais dans le verdict.
- `loadOptions`, `lookup` et `prefill` gardent leur traitement d'un fetch qui
  échoue — liste vide, valeur laissée, `onError` — **et** consignent la failure
  au lieu de se taire. Un hook ou une règle qui lève est consigné de même par le
  moteur, en plus de `form.engineErrors`, qui ne change pas.
- `ctx.reportFailure(error, source?)` sur le contexte de behavior, pour un
  behavior écrit à la main qui attrape lui-même.
- Une failure est remplacée par la réaction suivante de la même source —
  montage, saisie, dépendance ; pas un focus ni un submit —, effacée au `reset()`
  et au démontage.
- `failed` devient un mot réservé du moteur : un `mark("failed")` d'application
  est refusé, comme pour tout flag du contrôleur.
- `react-slz-form` : `useField()` rend `failures`, `useForm()` rend `failures`
  et le flag `failed`.
