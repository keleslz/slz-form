---
"core-slz-form": minor
---

Deux helpers de plus, nus et dans `behaviorsFor` : `clearOn` et `readOnly`.

- `clearOn({ watch })` — vide le champ quand l'un des champs observés passe
  d'une valeur à une autre : un code postal n'a plus de sens quand le pays de
  livraison change. Un préremplissage qui arrive (de vide à une valeur) ou une
  remise à zéro (d'une valeur à vide) ne vident rien. Il passe
  par `ctx.clear()`, pas par `setValue(undefined)` : le champ repart non
  touché, un champ obligatoire n'affiche pas « requis » pour un effacement que
  l'utilisateur n'a pas fait. Son verdict reste : vide et obligatoire, le
  formulaire ne part toujours pas.
- `readOnly()` — émet `readonly` au montage : un champ dérivé, lisible, jamais
  saisi. La valeur vient d'un autre behavior ou du préremplissage.

Les formes nues `clearOn(watch)` et `readOnly()` sont exportées aussi. Rien
d'autre ne change.
