---
id: installation
title: Installation
sidebar_position: 2
description: Installer les paquets dans votre application.
---

import Tabs from "@theme/Tabs";
import TabItem from "@theme/TabItem";

# Installation

**Prérequis :** Node.js ≥ 20.19.

## Dans votre application {#in-your-application}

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

Le moteur seul suffit si vous n'utilisez pas React :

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

Les paquets sont publiés en ESM seulement : un projet qui charge ses modules avec `require()` ne peut pas les utiliser.
