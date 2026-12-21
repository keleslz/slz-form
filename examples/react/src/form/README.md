# `form/` — la commande de véhicule, côté slz-form

Un seul formulaire dans cet exemple, donc un seul étage : tout ce qui décrit la
commande au moteur est ici. Rien de React.

- `form.ts` — l'instance, créée avec le module. Pas de provider, pas de
  contexte : les composants de champ la retrouvent par son nom dans
  `register.ts`.
- `fields.ts` — la carte des champs, les options de contexte, les valeurs par
  défaut. C'est la source du typage de tout le reste.
- `Forms.ts` — la map nom de formulaire → carte de champs, qui type les
  composants de `page/with-slz/field/`.
- `record.ts`, `payload.ts` — ce qu'on charge, ce qu'on envoie.
- `orderBehaviors.ts` — les helpers du moteur liés à la carte, exportés
  directement depuis `behaviorsFor<VehicleOrderFields>()` : `watched`,
  `hideWhen`, `lockWhile`, `lockUntilValid`, `loadOptions`, `lookup`,
  `prefill`, `suggest`, `clearOn`, `readOnly`.
- `behavior/` — les réactions, une par fichier, nommées par ce qu'elles font :
  `hideOnWeb`, `lockWithoutBrand`, `loadModelOptions`… Trois génériques que le
  moteur n'offre pas encore y vivent aussi (`lockWhileBusy`, `loadOptionsThen`,
  `copyMeta` dans `extraBehaviorsFor`).
- `validator/` — les classes de règles (`*Validator.ts`) et leurs instances
  posées sur les champs (`*Rules.ts`), plus la clé de contrôle du VIN.

La page `page/with-slz/index.tsx` consomme tout ça : elle pose sur chaque champ
`validator={…}` et `behaviors={[…]}`, et rien d'autre ne décrit la commande.
