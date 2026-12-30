---
id: installation
title: Installation
sidebar_position: 2
description: Install the packages in your application.
---

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

# Installation

**Requirements:** Node.js ≥ 20.19.

## In your application

<Tabs groupId="package-manager">
  <TabItem value="npm" label="npm" default>

```bash
npm install core-slz-form react-slz-form
```

  </TabItem>
  <TabItem value="yarn" label="yarn">

```bash
yarn add core-slz-form react-slz-form
```

  </TabItem>
  <TabItem value="pnpm" label="pnpm">

```bash
pnpm add core-slz-form react-slz-form
```

  </TabItem>
  <TabItem value="bun" label="bun">

```bash
bun add core-slz-form react-slz-form
```

  </TabItem>
</Tabs>

The engine alone is enough if you do not use React:

<Tabs groupId="package-manager">
  <TabItem value="npm" label="npm" default>

```bash
npm install core-slz-form
```

  </TabItem>
  <TabItem value="yarn" label="yarn">

```bash
yarn add core-slz-form
```

  </TabItem>
  <TabItem value="pnpm" label="pnpm">

```bash
pnpm add core-slz-form
```

  </TabItem>
  <TabItem value="bun" label="bun">

```bash
bun add core-slz-form
```

  </TabItem>
</Tabs>

The packages are published as ESM only: a project that loads its modules with `require()` cannot use them.
