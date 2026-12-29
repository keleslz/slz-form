# react-slz-form

The React adapter of [slz-form](https://keleslz.github.io/slz-form/): a few hooks, no provider, no context. The logic lives entirely in [`core-slz-form`](https://keleslz.github.io/slz-form/docs/getting-started/installation); your components read flags and forward input.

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
npm install core-slz-form react-slz-form
```

**Peer dependencies: `react` and `core-slz-form`**, installed once, at the root of your app. Two copies of `react` break the hooks; two copies of `core-slz-form` make the engine silently ignore the flags a behavior returns. With `npm link`, dedupe explicitly in your bundler (`resolve.dedupe` in Vite).

**ESM only**: no CommonJS build. **Client only for now**: the hooks read their state through `useSyncExternalStore` without `getServerSnapshot`, so server rendering is not supported yet.

[Installation](https://keleslz.github.io/slz-form/docs/react/installation) · [Hooks](https://keleslz.github.io/slz-form/docs/react/hooks) · [API reference](https://keleslz.github.io/slz-form/docs/reference/react-slz-form) · [Live demo](https://keleslz.github.io/slz-form/)

## License

[MIT](./LICENSE)
