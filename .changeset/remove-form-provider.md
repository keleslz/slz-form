---
"slz-react-form": minor
---

`FormProvider` et `useFormRegister` sont retirés de l'adaptateur React.

Le registre des formulaires est un objet de module : les composants adressent
un formulaire par son nom, et `hooksForRegister<Forms>(register)` y lie
`formOf` et `useFieldOf`, typés par la map des formulaires. Un contexte React
faisait doublon avec ce chemin, et rien ne l'utilisait.

Pour un outil transverse — un panneau qui liste tous les formulaires —,
importez le registre depuis son module au lieu de le lire dans un contexte :

```ts
import { register } from "./form/register";

register.names();
register.snapshots();
```
