---
"react-slz-form": minor
---

`hooksForRegister` déduit la map des formulaires du registre.

Le registre porte maintenant sa map (`new FormRegister<Forms>(...)`), donc
`hooksForRegister(register)` n'a plus besoin de paramètre de type. Le `formOf`
qu'il rend est celui du registre, et `useFieldOf` ne change pas.

```ts
import { FormRegister } from "core-slz-form";
import { hooksForRegister } from "react-slz-form";

export const register = new FormRegister<Forms>({ values: [addressForm, orderForm] });
export const { formOf, useFieldOf } = hooksForRegister(register);
```

`FormsShape` vient maintenant de `core-slz-form`, et `react-slz-form` le
réexporte : un import existant continue de marcher. Rien ne casse non plus pour
un registre déclaré sans map : `hooksForRegister<Forms>(register)` compile
toujours.
