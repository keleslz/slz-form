# core-slz-form

The framework-agnostic engine of [slz-form](https://keleslz.github.io/slz-form/): it owns the state of every field, judges its value and runs the reactions between fields, so the view only reads flags.

```
            ① View
     the component, written once
   reads flags, forwards input
                 │
              (field)
            ┌────┴────┐
   ② Validator        ③ Behavior
   the business rule  the reaction to other fields
   IValidator         behaviorsFor · IBehavior
```

Reading: ① the view, written once per kind of field; ② the validator, written once per business rule; ③ the behavior, written once per reaction, or taken from `behaviorsFor`. A field assembles one of each, or several.

```bash
npm install core-slz-form
```

**Zero runtime dependencies.** **ESM only**: no CommonJS build. No framework required: the engine runs as is in a browser, under Node, Deno or Bun. For React, add [`react-slz-form`](https://keleslz.github.io/slz-form/docs/react/installation).

[Installation](https://keleslz.github.io/slz-form/docs/getting-started/installation) · [Get started](https://keleslz.github.io/slz-form/docs/getting-started/first-form) · [API reference](https://keleslz.github.io/slz-form/docs/reference/core-slz-form) · [Live demo](https://keleslz.github.io/slz-form/)

## License

[MIT](./LICENSE)
