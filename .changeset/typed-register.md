---
"core-slz-form": minor
---

Le registre des formulaires est typé par la map des formulaires de l'application.

`FormRegister` prend cette map en paramètre de type. `get`, `require` et le
nouveau `formOf` rendent le formulaire typé par sa map, et le nom passé est
vérifié contre ses clés. `formOf` est lié au registre : le module du registre
l'exporte une fois, sans React.

```ts
import { FormRegister } from "core-slz-form";

type Forms = { address: AddressFields; order: OrderFields };

export const register = new FormRegister<Forms>({ values: [addressForm, orderForm] });
export const { formOf } = register;

formOf("address").field("postcode", {});  // compile
formOf("adress");                         // ne compile pas
```

`FormsShape`, la forme de cette map, vit maintenant dans le cœur. Rien ne
casse : sans paramètre de type, le registre accepte tout nom et rend un
`FormController<any>`, comme avant.
