---
"core-slz-form": minor
"react-slz-form": minor
---

Les paquets npm changent de nom : `slz-form` devient **`core-slz-form`** et
`slz-react-form` devient **`react-slz-form`**. Les adaptateurs à venir suivront
la même forme, `angular-slz-form` et `vue-slz-form`.

Rien n'était encore publié, aucun consommateur n'est cassé. Le projet, le dépôt
`keleslz/slz-form` et le site gardent leur nom ; seuls les spécificateurs
d'import et les commandes d'installation changent :

```ts
import { FormController } from "core-slz-form";
import { hooksFor } from "react-slz-form";
```
