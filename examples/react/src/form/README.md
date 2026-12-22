# `form/` — la commande de véhicule, côté slz-form

Un seul formulaire dans cet exemple, donc un seul étage : tout ce qui décrit la
commande au moteur est ici. Rien de React.

- `FormController.ts` — l'instance, créée avec le module. Pas de provider, pas
  de contexte : les composants de champ la retrouvent par son nom dans
  `register.ts`.
- `serverIssues.ts` — les constats renvoyés par le serveur après l'envoi (422),
  des `ExternalValidator` posés sur les champs concernés.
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
- `validator/` — les classes de règles (`*Validator.ts`), plus la clé de
  contrôle du VIN. L'instance se crée au champ, dans la vue (`validator={new
  EmailValidator()}`) ; seuls les `ExternalValidator` du 422, alimentés par la
  page, sont des instances de module (`serverIssues.ts`).

La page `page/with-slz/index.tsx` consomme tout ça : elle pose sur chaque champ
`validator={…}` et `behaviors={[…]}`, et rien d'autre ne décrit la commande.
