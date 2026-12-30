---
id: validate
title: Validation
sidebar_position: 2
description: Un validator juge une valeur, et c'est la seule source de validité de son champ.
---

# Validation

Un validator **juge** une valeur : c'est la seule source de validité de son
champ. Vous étendez `IValidator<T>`, où `T` est le type de la valeur, et vous
signalez les constats par `report`. Le même contrat couvre texte, nombres, booléens, listes d'options, fichiers et dates : chaque validator juge son propre type.

## Une règle {#a-rule}

```ts
import { IValidator, type ValidationReport } from "core-slz-form";

class EmailValidator extends IValidator<string> {
    protected validate(value: string, report: ValidationReport) {
        report.errorIf(!value.includes("@"), "Invalid email address");
    }
}

form.field("email", { required: true, validator: new EmailValidator() });
```

La règle s'exécute à chaque changement de valeur, par `change()`, par une
valeur écrite par un behavior, au montage du champ, et à nouveau quand on
quitte le champ et à la soumission.

Une règle peut être `async` : renvoyez une promesse, et le champ porte `loading`
jusqu'à ce qu'elle aboutisse. Passez `ctx.signal` (le troisième argument) à
`fetch`, pour qu'une requête soit annulée au démontage du champ. Si la valeur change pendant l'attente, la passe dépassée est périmée : sa réponse n'écrit ni verdict ni flag, seule la dernière compte.

:::caution Une instance de validator pour un seul champ
Une instance de validator porte le verdict de son champ. Passer la même instance
comme `validator` de deux champs lève une erreur à la création du second.
Créez-en une par champ. (Un membre d'un tableau d'au moins deux validators peut
être partagé : c'est le tableau qui porte le verdict.)
:::

## Valeurs vides et `required` {#empty-values-and-required}

Les règles **ne s'exécutent pas sur une valeur vide**, `undefined`, `null`, une
chaîne blanche, un tableau vide. Qu'un champ vide soit acceptable ou non, c'est
ce que dit `required` :

| Option du champ | Effet |
|---|---|
| `required: true` | une valeur vide reçoit un constat bloquant, `code: "required"`, message `"This field is required"` |
| `requiredMessage: "…"` | remplace ce message |
| `requiredTrue: true` | avec `required: true`, traite aussi `false` comme vide, pour une case à cocher qui doit être cochée. Seul, il empêche seulement les règles de s'exécuter sur `false` ; utilisez-le avec `required: true` |

Une règle qui décide **elle-même** si le champ est obligatoire (« obligatoire si
le compte est professionnel ») doit s'exécuter sur les valeurs vides : déclarez
`readonly validateWhenEmpty = true`, et la valeur reçue peut alors être
`undefined`.

## Constats : gravité et code {#issues-severity-and-code}

```ts
report.error("Expected format: CUST-42-9013", { code: "format" });
report.warn("This postcode looks unusual", { code: "unusual" });
report.errorIf(condition, "message", { code: "…" });
report.warnIf(condition, "message", { code: "…" });
```

- Une **erreur** bloque la soumission. Un **avertissement**, non.
- Le `code` est pour **vous** : afficher le message sous le champ, dans un toast
  ou nulle part, le traduire… Le moteur transporte `severity` et `code`, et ne
  décide jamais de l'affichage.

Sur le champ, lisez-les comme des données :

| Lecture | Donne |
|---|---|
| `snapshot.errors` | les messages bloquants uniquement |
| `snapshot.error` | le premier message bloquant, ou `undefined` |
| `snapshot.warnings` | les messages non bloquants |
| `snapshot.issues` | tous les constats, avec `message`, `severity` et `code` |

`form.snapshot.errors` donne les messages bloquants de tous les champs montés et
visibles, indexés par nom de champ, et, pour chaque liste qui a un constat
bloquant, les messages de ses lignes sous le nom de la liste.

Le moteur écrit lui-même deux messages : `"This field is required"`
(`code: "required"`, remplaçable par `requiredMessage`) et
`"Validation unavailable"` (`code: "unverified"`, voir
[Une passe interrompue](../model/interrupted-pass.md)). Pour les traduire,
routez sur `code`.

## Lire un autre champ {#reading-another-field}

Déclarez dans `watch` les champs que lit la règle ; elle est relancée quand
**leur valeur** change.

```ts
import { IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";

class SameAsPassword extends IValidator<string> {
    readonly watch = ["password"];
    protected validate(value: string, report: ValidationReport, ctx: ValidationContext) {
        report.errorIf(value !== ctx.watched("password")?.value, "Does not match");
    }
}
```

Liez la règle à la carte des champs et la lecture revient typée :
`Validator<Fields, string>` n'accepte dans `watch` que des noms de la carte, et
`this.watched(ctx, name)` rend le champ observé avec le type de sa valeur,
comme `Behavior<Fields, T>` le fait pour un behavior écrit à la main.

```ts
import { Validator, type ValidationContext, type ValidationReport } from "core-slz-form";

type SignupFields = { password: string; confirm: string };

class SameAsPassword extends Validator<SignupFields, string> {
    override readonly watch = ["password"] as const;
    protected validate(value: string, report: ValidationReport, ctx: ValidationContext) {
        report.errorIf(value !== this.watched(ctx, "password")?.value, "Does not match");
    }
}
```

`ctx.watched(name)` **lève une erreur** pour un nom absent de `watch`. Le moteur
attrape cette erreur, donc rien ne plante : le champ reçoit un
constat `"unverified"` (ou le refus d'une autre règle), et l'erreur est enregistrée
dans `form.engineErrors`, facile à manquer si vous ne le lisez jamais. Voir
[Lire un champ observé](dependencies.md#reading-a-watched-field).

:::caution Utilisez `ctx.watched()`, pas `ctx.form.field()`
`ctx.form.field(name)` et `ctx.form.values()` lisent aussi d'autres champs, mais
rien ne les vérifie contre `watch` et rien ne relance la règle quand ils
changent : le verdict devient périmé sans bruit. Lisez ce dont vous dépendez
avec `ctx.watched()`.
:::

Une règle croisée affiche son erreur sur le champ qui la porte, et seulement
une fois ce champ touché. Si `confirm` contient déjà une valeur mais n'a pas été
touché quand un changement de `password` le rend faux, le verdict du formulaire
passe à `error` alors que `confirm` n'affiche rien, jusqu'à ce que
l'utilisateur y arrive, ou soumette. Posez la règle sur le champ rempli en
dernier, ou affichez `form.snapshot.errors`.

## Plusieurs validators sur un champ {#several-validators-on-one-field}

Passez un tableau. Chaque validator garde ses propres règles, et leurs constats
s'additionnent :

```ts
import { ExternalValidator } from "core-slz-form";

const serverIssues = new ExternalValidator<string>();

form.field("email", { validator: [new EmailValidator(), serverIssues] });

// after the server answered 422
serverIssues.set([{ message: "Already taken", severity: "error", code: "taken" }]);
```

`ExternalValidator` porte des constats venus de l'extérieur, typiquement une
réponse du serveur. `set()` les applique tout de suite, même si la valeur n'a
pas changé ; ils sont **effacés dès que la valeur change**, parce qu'une erreur
serveur porte sur ce qui a été envoyé, pas sur ce que l'utilisateur est en train
de corriger. `clear()` les retire à la main.

Seul `severity: "error"` bloque. Si votre serveur emploie d'autres mots,
traduisez-les en `"error"` ou `"warning"` avant d'appeler `set()`.

## Attendre avant de valider {#waiting-before-validating}

```ts
import { DebouncedValidator } from "core-slz-form";

new DebouncedValidator(new UsernameValidator(), 400);
```

`UsernameValidator` représente n'importe laquelle de vos règles, typiquement
une règle qui demande au serveur si le nom est libre. `DebouncedValidator` attend
que l'utilisateur ait cessé de taper depuis 400 ms avant d'exécuter la règle
qu'il enveloppe. Le champ est `loading` dès la
première frappe. Quitter le champ ou soumettre exécute tout de suite la règle en
attente : un formulaire soumis dans les 400 ms n'est jamais jugé sur un verdict
périmé. `required` n'est pas différé.

:::tip Deux sortes de délai
`DebouncedValidator` diffère un validator, qui **juge** une valeur. L'option
`debounce` de `lookup` et `loadOptions` diffère un behavior, qui **écrit** une
valeur ou des options. L'un ne remplace pas l'autre.
:::

## Quand une règle casse {#when-a-rule-crashes}

Quand une règle lève une erreur, la passe de validation est interrompue. C'est
vrai pour une règle synchrone ou `async` (une promesse rejetée), seule ou dans
un tableau de validators. Le champ reçoit alors le constat bloquant
`"unverified"` (message : `"Validation unavailable"`), ou le refus qu'une autre
règle a déjà donné dans la passe. Il ne reçoit ni `valid`, ni le verdict
précédent. La panne est enregistrée dans `form.engineErrors`, avec
`scope: "validator"` et le nom de la règle. Pour laisser passer la valeur quand
une vérification est indisponible, voir
[Une passe interrompue n'est pas un verdict](../model/interrupted-pass.md).
