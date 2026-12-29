---
id: installation
title: Installation
sidebar_position: 2
description: Install the packages, or run the demo from the repository.
---

# Installation

**Requirements:** Node.js ≥ 20.19, npm. TypeScript with `strict: true` — the
narrowing of field names and values depends on it.

## In your application

```bash
npm install core-slz-form react-slz-form
```

:::warning Pre-release
Nothing is on npm yet. The names `core-slz-form`, `react-slz-form`,
`angular-slz-form` and `vue-slz-form` are available, and the API may still
move.
:::

The engine alone is enough if you do not use React:

```bash
npm install core-slz-form
```

`core-slz-form` has **zero runtime dependencies** and ships **ESM** only — no
CommonJS build.

### A single copy of each

`core-slz-form` and `react` are **peer dependencies** of the React adapter: your
application must resolve a single copy of each.

Two copies of React break hooks. Two copies of `core-slz-form` break the engine's
`instanceof BehaviorState` check — flags are then **silently** ignored, which
is far worse than an error. If a behavior seems to have no effect, check this
first.

## From the repository

```bash
git clone https://github.com/keleslz/slz-form.git
cd slz-form
npm install     # npm workspaces: everything is linked locally
npm run dev     # opens the React demo
```

The demo is **one form, two implementations**: a 33-field vehicle order, in
create and edit modes, with dependent lists, prefills, remote checks, locks by
role and channel. One tab declares it on the engine, the other writes the same
form by hand with `useState`; same markup, same fake API, and a per-field render
counter makes the gap visible. `npm run test:e2e` plays one scenario on both
tabs and diffs what the user sees.

In development, the demo points at the packages' **sources**: editing the
engine hot-reloads the demo, with no rebuild.

### The checks

```bash
npm run typecheck      # all 3 workspaces
npm run lint
npm test               # engine unit tests
npm run test:e2e       # the demo in a real browser
npm run build          # packages (tsup) then demo (vite)
```

CI replays all of this on every PR, plus the content actually published
(`npm pack --dry-run`).

## The documentation site

It lives in `website/`, **outside** the npm workspaces: Docusaurus pulls in a
lot of dependencies, and the engine's CI jobs should not have to pay for them.

```bash
npm install            # at the root first: TypeDoc reads the sources through this path
cd website
npm install
npm start
```
