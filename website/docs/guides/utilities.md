---
id: utilities
title: Utilities
description: The public helpers exported by the slz-form core.
---

# Utilities

Start with `behaviorsFor(form)` for helpers typed against your field map. This
table lists the core utility exports from `core-slz-form`. Two additional helpers,
`suggest` and `lockUntilValid`, are available only through `behaviorsFor`.

| Helper | What it does | Guide | API |
|---|---|---|---|
| `behaviorsFor` | Binds ready-made behaviors to your form's field names and types. | [First form](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/behaviorsFor) |
| `clearOn` | Clears the field's value and touched state when a watched field goes from one non-empty value to another. | [First form](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/clearOn) |
| `hideWhen` | Sets `invisible` while a condition holds. | [First form](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/hideWhen) |
| `loadOptions` | Loads the field's options on mount by default and can reload them on changes. | [First form](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/loadOptions) |
| `lockWhile` | Sets `locked` while a condition holds. | [First form](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/lockWhile) |
| `lockedWhilePending` | Use as `pending: lockedWhilePending` to set both `loading` and `locked` during async work. | [First form: pending options](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/lockedWhilePending) |
| `lookup` | Fetches and writes a value when the field or a watched field changes. | [First form](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/lookup) |
| `openWhilePending` | Use as `pending: openWhilePending` to set `loading` without locking the field. | [First form: pending options](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/openWhilePending) |
| `prefill` | Fetches and fills the field's value on mount without marking it touched. | [Prefill a field](./prefill.md) | [Reference](/docs/reference/core-slz-form/functions/prefill) |
| `readOnly` | Sets `readonly` on mount so the view can display a value without letting the user edit it. | [First form](../getting-started/first-form.md#the-ready-made-behaviors) | [Reference](/docs/reference/core-slz-form/functions/readOnly) |
