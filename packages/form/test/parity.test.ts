import { describe, expect, expectTypeOf, it } from "vitest";
import {
    Behavior,
    behaviorsFor,
    ExternalValidator,
    FormController,
    IValidator,
    type BehaviorContext,
    type BehaviorState,
    type FieldOption,
    type IBehavior,
    type ValidationContext,
    type ValidationReport,
    Validator,
    type WatchReader,
} from "../src/index";
import { copyFrom, until, wait } from "./helpers";

/**
 * Le critère d'acceptation du chantier : chaque cas que l'audit avait classé
 * « impossible » ou « possible seulement en trichant » doit s'écrire avec un
 * **behavior** ou un **validator**, et rien d'autre.
 *
 * La règle que ces tests font respecter : aucun d'eux ne capture le
 * `FormController` par closure. Tout passe par `ctx` — c'est précisément ce que
 * l'audit reprochait aux contournements d'alors, puisqu'ils contredisaient les
 * invariants affichés par le projet.
 */
describe("parité — ce qui exigeait de modifier le cœur", () => {
    it("validation croisée : le validator déclare et lit, sans connaître le formulaire", async () => {
        class SameAs extends IValidator<string> {
            readonly other: string;
            override readonly watch: readonly string[];

            constructor(other: string) {
                super();
                this.other = other;
                this.watch = [other];
            }

            protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
                report.errorIf(value !== ctx.watched(this.other)?.value, "ne correspond pas");
            }
        }

        const form = new FormController<{ pwd: string; confirm: string }>({ name: "p1" });
        const pwd = form.field("pwd", {});
        const confirm = form.field("confirm", { validator: new SameAs("pwd") });
        pwd.mount();
        confirm.mount();
        form.mount();

        pwd.change("secret");
        confirm.change("secret");
        await wait(20);
        expect(confirm.snapshot.ui.validity).toBe("valid");

        pwd.change("autre");
        await wait(30);
        expect(confirm.snapshot.ui.validity).toBe("error");
    });

    it("réagir à l'ÉTAT d'un voisin, et non à sa valeur", async () => {
        const lockUntilNeighbourValid: IBehavior<string> = {
            watch: [{ field: "src", on: ["validity"] }],
            onMount: (ctx) => ctx.state.lock(),
            onDependencyChanged: (ctx, dependency) =>
                (dependency.ui.validity === "valid" ? ctx.state.unlock() : ctx.state.lock()),
        };

        class NonEmpty extends IValidator<string> {
            protected validate(value: string, report: ValidationReport): void {
                report.errorIf(value.trim() === "", "obligatoire");
            }
        }

        const form = new FormController<{ src: string; dst: string }>({ name: "p2" });
        const src = form.field("src", { validator: new NonEmpty() });
        const dst = form.field("dst", { behaviors: [lockUntilNeighbourValid] });
        src.mount();
        dst.mount();
        form.mount();
        await wait(20);
        expect(dst.snapshot.hasFlag("locked")).toBe(true);

        src.change("rempli");
        await wait(30);
        expect(dst.snapshot.hasFlag("locked")).toBe(false);
    });

    it("`required` conditionnel : la règle vit dans le validator, pas dans la vue", async () => {
        class RequiredWhenPro extends IValidator<string> {
            override readonly watch = ["accountType"];
            // La règle décide elle-même de l'obligation : elle doit donc être
            // consultée y compris quand le champ est vide.
            override readonly validateWhenEmpty = true;

            protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
                const pro = ctx.watched("accountType")?.value === "pro";
                report.errorIf(pro && (value ?? "").trim() === "", "obligatoire pour un compte pro");
            }
        }

        const form = new FormController<{ accountType: string; vat: string }>({ name: "p3" });
        const type = form.field("accountType", {});
        const vat = form.field("vat", { validator: new RequiredWhenPro() });
        type.mount();
        vat.mount();
        form.mount();

        type.change("particulier");
        vat.change(" ");
        await wait(20);
        expect(vat.snapshot.ui.validity).toBe("valid");

        type.change("pro");
        await wait(30);
        expect(vat.snapshot.ui.validity).toBe("error");
    });

    it("erreurs serveur : un validator les porte, l'invariant 13 tient", async () => {
        const serverIssues = new ExternalValidator<string>();
        const form = new FormController<{ email: string }>({ name: "p4" });
        const email = form.field("email", { validator: [serverIssues] });
        email.mount();
        form.mount();
        email.change("ada@lovelace.dev");
        await wait(20);

        serverIssues.set([{ message: "Déjà pris", severity: "error", code: "taken" }]);
        await wait(30);
        expect(email.snapshot.issues[0]?.code).toBe("taken");
        expect(form.snapshot.hasFlag("valid")).toBe(false);
    });

    it("avertissement non bloquant : signalé, sans peser sur la soumission", async () => {
        class Unusual extends IValidator<string> {
            protected validate(value: string, report: ValidationReport): void {
                report.warnIf(!value.startsWith("75"), "code postal inhabituel", { code: "unusual" });
            }
        }
        const form = new FormController<{ postcode: string }>({ name: "p5" });
        const postcode = form.field("postcode", { validator: new Unusual() });
        postcode.mount();
        form.mount();
        postcode.change("13001");
        await wait(20);

        expect(postcode.snapshot.warnings).toEqual(["code postal inhabituel"]);
        await expect(form.submit()).resolves.toBe(true);
    });

    it("readonly : lisible et non modifiable, distinct de grisé", async () => {
        const readOnlyWhileQuoted: IBehavior<string> = {
            watch: ["status"],
            onDependencyChanged: (ctx, dependency) =>
                (dependency.value === "quoted" ? ctx.state.readOnly() : ctx.state.writable()),
        };
        const form = new FormController<{ status: string; amount: string }>({ name: "p6" });
        const status = form.field("status", {});
        const amount = form.field("amount", { behaviors: [readOnlyWhileQuoted] });
        status.mount();
        amount.mount();
        form.mount();

        status.change("quoted");
        await wait(20);
        expect(amount.snapshot.hasFlag("readonly")).toBe(true);
        expect(amount.snapshot.hasFlag("locked")).toBe(false);
    });

    it("échec réseau : discernable d'une liste légitimement vide", async () => {
        const form = new FormController<{ list: string }>({ name: "p7" });
        const { loadOptions } = behaviorsFor(form);
        const failures: unknown[] = [];

        form.field("list", {
            behaviors: [loadOptions({
                field: "list",
                fetch: () => Promise.reject(new Error("503")),
                onError: (error) => failures.push(error),
            })],
        }).mount();
        form.mount();
        await wait(40);

        expect(failures).toHaveLength(1);
    });

    it("pagination : un behavior accumule ses options sans état partagé entre champs", async () => {
        const paginated = (): IBehavior<string> => {
            // L'état vit par nom de champ, comme les debouncers de `loadOptions` :
            // partager l'instance entre deux champs ne les couple pas.
            const pages = new Map<string, FieldOption<string>[]>();
            const loadPage = async (ctx: BehaviorContext<string>): Promise<void> => {
                const accumulated = pages.get(ctx.name) ?? [];
                const page = accumulated.length / 2 + 1;
                await wait(5);
                accumulated.push(
                    { value: `p${page}-a`, label: `Page ${page} A` },
                    { value: `p${page}-b`, label: `Page ${page} B` },
                );
                pages.set(ctx.name, accumulated);
                ctx.setOptions([...accumulated]);
            };
            return {
                onMount: (ctx) => void loadPage(ctx),
                onBlur: (ctx) => void loadPage(ctx),
            };
        };

        // Deux champs, **une seule instance** de behavior : c'est là que
        // l'isolation se vérifie. Avec un seul champ, la propriété annoncée ne
        // serait jamais exercée.
        const shared = paginated();
        const form = new FormController<{ city: string; town: string }>({ name: "p8" });
        const city = form.field("city", { behaviors: [shared] });
        const town = form.field("town", { behaviors: [shared] });
        city.mount();
        town.mount();
        form.mount();
        await wait(40);
        expect(city.snapshot.options).toHaveLength(2);
        expect(town.snapshot.options).toHaveLength(2);

        city.blur();
        await wait(40);
        expect(city.snapshot.options).toHaveLength(4);
        expect(city.snapshot.options[2]?.value).toBe("p2-a");
        // L'autre champ n'a pas bougé : les accumulations ne se mélangent pas.
        expect(town.snapshot.options).toHaveLength(2);
    });

    it("chaîne synchrone : plus besoin de différer l'écriture d'une microtâche", async () => {
        const form = new FormController<{ a: string; b: string; c: string }>({ name: "p9" });
        const a = form.field("a", {});
        const b = form.field("b", { behaviors: [copyFrom("a")] });
        const c = form.field("c", { behaviors: [copyFrom("b")] });
        a.mount();
        b.mount();
        c.mount();
        form.mount();

        a.change("1");
        await wait(20);
        expect(c.snapshot.value).toBe("c:b:1");
    });

    it("champ conditionnel obligatoire : masqué veut dire hors de la validité", async () => {
        const form = new FormController<{ brand: string; otherBrand: string }>({ name: "p10" });
        const { hideWhen } = behaviorsFor(form);
        const brand = form.field("brand", {});
        const other = form.field("otherBrand", {
            required: true,
            behaviors: [hideWhen({ watch: ["brand"], when: (deps) => deps.brand !== "autre" })],
        });
        brand.mount();
        other.mount();
        form.mount();

        brand.change("renault");
        await wait(30);
        expect(other.snapshot.hasFlag("invisible")).toBe(true);
        await expect(form.submit()).resolves.toBe(true);

        brand.change("autre");
        await wait(30);
        expect(other.snapshot.hasFlag("invisible")).toBe(false);
        await expect(form.submit()).resolves.toBe(false);
    });

    it("skeleton pendant un chargement : un flag de l'application suffit", async () => {
        // Le cas qui a motivé l'ouverture du vocabulaire. Le moteur ne connaît
        // ni « skeleton » ni ce qu'il faut en faire ; il le transporte, la vue
        // en décide. Rien n'est capturé : tout passe par `ctx`.
        const form = new FormController<{ profile: string }>({ name: "p11" });
        const loadProfile: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton"));
                await wait(20);
                if (ctx.signal.aborted) {
                    return;
                }
                ctx.setValue("Ada");
                return ctx.state.unmark("skeleton");
            },
        };
        const profile = form.field("profile", { behaviors: [loadProfile] });
        profile.mount();
        form.mount();

        await until(() => profile.snapshot.hasFlag("skeleton"));
        // Un squelette n'est pas un verrou : la lib n'impose pas le couple.
        expect(profile.snapshot.hasFlag("locked")).toBe(false);

        await until(() => profile.snapshot.value === "Ada");
        expect(profile.snapshot.hasFlag("skeleton")).toBe(false);
    });

    it("vider un champ quand sa dépendance change, sans le marquer touché : `clearOn`", async () => {
        const { clearOn } = behaviorsFor<{ country: string; postcode: string }>();
        const form = new FormController<{ country: string; postcode: string }>({ name: "p-clear" });
        const country = form.field("country", {});
        const postcode = form.field("postcode", { required: true, behaviors: [clearOn({ watch: ["country"] })] });
        country.mount();
        postcode.mount();
        form.mount();

        country.change("FR");
        postcode.change("75001");
        postcode.blur();
        await wait(20);
        expect(postcode.snapshot.value).toBe("75001");
        expect(postcode.snapshot.hasFlag("touched")).toBe(true);

        country.change("CH");
        await wait(20);
        expect(postcode.snapshot.value).toBeUndefined();
        // Vidé par le moteur, pas par l'utilisateur : « requis » ne s'allume pas…
        expect(postcode.snapshot.hasFlag("touched")).toBe(false);
        expect(postcode.snapshot.hasFlag("error")).toBe(false);
        // …mais le verdict reste : vide et obligatoire, le formulaire ne part pas.
        expect(postcode.snapshot.errors.length).toBeGreaterThan(0);
        expect(form.snapshot.hasFlag("error")).toBe(true);
    });

    it("un champ dérivé, lisible et jamais saisi : `readOnly`", async () => {
        const { readOnly } = behaviorsFor<{ category: string }>();
        const form = new FormController<{ category: string }>({ name: "p-readonly" });
        const category = form.field("category", { behaviors: [readOnly()] });
        category.mount();
        form.mount();
        await wait(10);

        expect(category.snapshot.hasFlag("readonly")).toBe(true);
        expect(category.snapshot.hasFlag("locked")).toBe(false);
        category.unmount();
        category.mount();
        await wait(10);
        expect(category.snapshot.hasFlag("readonly")).toBe(true);
    });

    it("l'écriture de bas niveau est typée par la map : `watch` déclare, `this.watched` lit", async () => {
        type Fields = { mode: "create" | "edit"; auto: boolean; number: string };
        const requested: string[] = [];

        class AssignNumber extends Behavior<Fields, string> {
            override readonly watch = ["mode", "auto"] as const;

            override onMount(ctx: BehaviorContext<string>): BehaviorState {
                return this.assign(ctx);
            }

            override onDependencyChanged(ctx: BehaviorContext<string>): BehaviorState {
                return this.assign(ctx);
            }

            /** Les types, vérifiés sur un lecteur factice : rien n'est lu à l'exécution. */
            probe(reader: WatchReader): void {
                expectTypeOf(this.watched(reader, "mode")?.value).toEqualTypeOf<"create" | "edit" | undefined>();
                expectTypeOf(this.watched(reader, "auto")?.value).toEqualTypeOf<boolean | undefined>();
                // @ts-expect-error — `nope` n'est pas dans la map
                this.watched(reader, "nope");
            }

            private assign(ctx: BehaviorContext<string>): BehaviorState {
                const mode = this.watched(ctx, "mode")?.value;
                const auto = this.watched(ctx, "auto")?.value;
                if (mode === "create" && auto === true && ctx.getValue() === undefined) {
                    requested.push(mode);
                    ctx.setValue(`CMD-${requested.length}`);
                }
                return ctx.state;
            }
        }

        class WrongWatch extends Behavior<Fields, string> {
            // @ts-expect-error — un nom hors de la map ne compile pas
            override readonly watch = ["mode", "nope"] as const;
        }
        class WrongTarget extends Behavior<Fields, string> {
            // @ts-expect-error — la forme `{ field, on }` est contrainte de même
            override readonly watch = [{ field: "nope", on: ["value"] }] as const;
        }
        class OnActivity extends Behavior<Fields, string> {
            override readonly watch = [{ field: "mode", on: ["value", "activity"] }] as const;
        }
        expect(new WrongWatch().watch.length + new WrongTarget().watch.length + new OnActivity().watch.length).toBe(4);

        const behavior = new AssignNumber();
        behavior.probe({ watched: () => null });

        const form = new FormController<Fields>({ name: "p-typed-behavior" });
        const mode = form.field("mode", { initialValue: "edit" });
        const auto = form.field("auto", { initialValue: true });
        const number = form.field("number", { behaviors: [behavior] });
        mode.mount();
        auto.mount();
        number.mount();
        form.mount();
        await wait(10);
        expect(number.snapshot.value).toBeUndefined();

        mode.change("create");
        await wait(10);
        expect(number.snapshot.value).toBe("CMD-1");
        expect(requested).toEqual(["create"]);
        expect(form.engineErrors).toEqual([]);
    });

    it("un validator lié à la map : `watch` contraint, `this.watched` typé", async () => {
        type Fields = { start: string; end: string; note: string };

        class EndAfterStart extends Validator<Fields, string> {
            override readonly watch = ["start"] as const;

            /** Les types, vérifiés sur un lecteur factice. */
            probe(reader: WatchReader): void {
                expectTypeOf(this.watched(reader, "start")?.value).toEqualTypeOf<string | undefined>();
                // @ts-expect-error — `nope` n'est pas dans la map
                this.watched(reader, "nope");
            }

            protected validate(value: string, report: ValidationReport, ctx: ValidationContext): void {
                const start = this.watched(ctx, "start")?.value;
                report.errorIf(start !== undefined && value < start, "fin avant début", { code: "order" });
            }
        }

        class WrongWatch extends Validator<Fields, string> {
            // @ts-expect-error — un nom hors de la map ne compile pas
            override readonly watch = ["nope"] as const;
            protected validate(): void {}
        }
        // Le type refuse, le runtime ne filtre pas : la garde du moteur prend le relais.
        expect(new WrongWatch().watch).toEqual(["nope"]);

        const rule = new EndAfterStart();
        rule.probe({ watched: () => null });

        const form = new FormController<Fields>({ name: "p-typed-validator" });
        const start = form.field("start", {});
        const end = form.field("end", { validator: rule });
        start.mount();
        end.mount();
        form.mount();

        end.change("2026-01-05");
        start.change("2026-01-10");
        await wait(20);
        expect(end.snapshot.errors).toEqual(["fin avant début"]);

        start.change("2026-01-01");
        await wait(20);
        expect(end.snapshot.errors).toEqual([]);
        expect(form.engineErrors).toEqual([]);
    });

    it("un chargement qui échoue se voit sur le champ, hors verdict, et ne se tait pas", async () => {
        const { loadOptions } = behaviorsFor<{ brand: string; model: string }>();
        let failing = true;
        const models = loadOptions({
            field: "model",
            watch: ["brand"],
            fetch: ({ brand }) => (failing
                ? Promise.reject(new Error("réseau tombé"))
                : Promise.resolve([{ value: `${brand ?? ""}-1`, label: "1" }])),
        });
        const form = new FormController<{ brand: string; model: string }>({ name: "p-failures-load" });
        const brand = form.field("brand", { initialValue: "aurora" });
        const model = form.field("model", { behaviors: [models] });
        brand.mount();
        model.mount();
        form.mount();
        await wait(20);

        // Géré : liste vide, champ au repos, aucun constat — la saisie n'est pas fausse.
        expect(model.snapshot.options).toEqual([]);
        expect(model.snapshot.hasFlag("loading")).toBe(false);
        expect(model.snapshot.errors).toEqual([]);
        expect(form.snapshot.hasFlag("valid")).toBe(true);
        // Mais pas tu : la failure est sur le champ, avec son origine.
        expect(model.snapshot.hasFlag("failed")).toBe(true);
        expect(model.snapshot.failures.map(({ scope, hook, source }) => ({ scope, hook, source })))
            .toEqual([{ scope: "behavior", hook: "onMount", source: "loadOptions" }]);
        expect(model.snapshot.failures[0]?.error).toBeInstanceOf(Error);
        // …agrégée sur le formulaire, visible de ce qui l'écoute, sans canal nouveau.
        expect(form.snapshot.hasFlag("failed")).toBe(true);
        expect(Object.keys(form.snapshot.failures)).toEqual(["model"]);
        // Et `engineErrors` reste ce qu'il est : un helper qui gère ne le remplit pas.
        expect(form.engineErrors).toEqual([]);

        // La passe suivante de la même source remplace ce qu'elle avait consigné.
        failing = false;
        brand.change("borea");
        await wait(20);
        expect(model.snapshot.options.map((option) => option.value)).toEqual(["borea-1"]);
        expect(model.snapshot.hasFlag("failed")).toBe(false);
        expect(model.snapshot.failures).toEqual([]);
        expect(form.snapshot.hasFlag("failed")).toBe(false);
    });

    it("un lookup qui rejette laisse la valeur et consigne ; un reset efface", async () => {
        const { lookup } = behaviorsFor<{ postcode: string; city: string }>();
        const cityOf = lookup({
            field: "city",
            watch: ["postcode"],
            fetch: () => Promise.reject(new Error("503")),
        });
        const form = new FormController<{ postcode: string; city: string }>({ name: "p-failures-lookup" });
        const postcode = form.field("postcode", {});
        const city = form.field("city", { initialValue: "Lyon", behaviors: [cityOf] });
        postcode.mount();
        city.mount();
        form.mount();

        postcode.change("75001");
        await wait(20);
        expect(city.snapshot.value).toBe("Lyon");
        expect(city.snapshot.hasFlag("locked")).toBe(false);
        expect(city.snapshot.failures.map(({ hook, source }) => ({ hook, source })))
            .toEqual([{ hook: "onDependencyChanged", source: "lookup" }]);

        city.reset();
        await wait(10);
        expect(city.snapshot.failures).toEqual([]);
        expect(city.snapshot.hasFlag("failed")).toBe(false);
    });

    it("une règle qui casse : « non vérifié » dans le verdict, la cause dans les failures, et `engineErrors` inchangé", async () => {
        class Remote extends IValidator<string> {
            protected async validate(): Promise<void> {
                await wait(5);
                throw new Error("timeout");
            }
        }
        const form = new FormController<{ email: string }>({ name: "p-failures-rule" });
        const email = form.field("email", { validator: new Remote() });
        email.mount();
        form.mount();
        email.change("a@b.c");
        await wait(30);

        expect(email.snapshot.issues.map((issue) => issue.code)).toEqual(["unverified"]);
        expect(email.snapshot.failures.map(({ scope, hook, source }) => ({ scope, hook, source })))
            .toEqual([{ scope: "validator", hook: "validate", source: "Remote" }]);
        expect(email.snapshot.hasFlag("failed")).toBe(true);
        expect(form.engineErrors.map((error) => `${error.scope}/${error.kind}`)).toEqual(["validator/hook-error"]);
    });

    it("un behavior écrit à la main qui lève : consigné sur le champ **et** dans `engineErrors`", async () => {
        class Boom extends Behavior<{ a: string }, string> {
            override onMount(): BehaviorState {
                throw new Error("bug applicatif");
            }
        }
        const form = new FormController<{ a: string }>({ name: "p-failures-hook" });
        const a = form.field("a", { behaviors: [new Boom()] });
        a.mount();
        form.mount();
        await wait(10);

        expect(a.snapshot.failures.map(({ hook, source }) => ({ hook, source }))).toEqual([{ hook: "onMount", source: "Boom" }]);
        expect(form.engineErrors.map((error) => `${error.scope}/${error.kind}`)).toEqual(["behavior/hook-error"]);
        // Toujours pas un constat : un behavior n'émet pas de validité (invariant 13).
        expect(a.snapshot.errors).toEqual([]);
    });

    it("une failure survit aux hooks que sa source ne joue pas, et au submit", async () => {
        const { loadOptions } = behaviorsFor<{ brand: string }>();
        const brands = loadOptions({ field: "brand", fetch: () => Promise.reject(new Error("réseau tombé")) });
        const form = new FormController<{ brand: string }>({ name: "p-failures-survive" });
        const brand = form.field("brand", { behaviors: [brands] });
        brand.mount();
        form.mount();
        await wait(20);
        expect(brand.snapshot.hasFlag("failed")).toBe(true);

        brand.focus();
        brand.blur();
        brand.change("x");
        await wait(10);
        expect(brand.snapshot.hasFlag("failed")).toBe(true);
        await form.submit();
        expect(brand.snapshot.hasFlag("failed")).toBe(true);
        expect(brand.snapshot.failures).toHaveLength(1);
    });

    it("un run de validation périmé qui casse ne consigne rien : le verdict affiché et la failure vont ensemble", async () => {
        let slow = true;
        class Flaky extends IValidator<string> {
            protected async validate(): Promise<void> {
                if (slow) {
                    slow = false;
                    await wait(30);
                    throw new Error("timeout du premier run");
                }
            }
        }
        const form = new FormController<{ a: string }>({ name: "p-failures-stale" });
        const a = form.field("a", { validator: new Flaky() });
        a.mount();
        form.mount();
        a.change("1");
        await wait(5);
        a.change("12");
        await wait(60);

        expect(a.snapshot.errors).toEqual([]);
        expect(a.snapshot.failures).toEqual([]);
        expect(a.snapshot.hasFlag("failed")).toBe(false);
        // L'échec périmé reste visible du système : `engineErrors` l'a.
        expect(form.engineErrors.map((error) => error.scope)).toEqual(["validator"]);
    });

    it("le démontage efface les failures, celle d'un `onUnmount` qui lève comprise", async () => {
        const { prefill } = behaviorsFor<{ a: string }>();
        const failing = prefill({ field: "a", fetch: () => Promise.reject(new Error("503")) });
        const form = new FormController<{ a: string }>({ name: "p-failures-unmount" });
        const a = form.field("a", { behaviors: [failing, { onUnmount: () => { throw new Error("cleanup"); } }] });
        a.mount();
        form.mount();
        await wait(20);
        expect(a.snapshot.failures.map((failure) => failure.source)).toEqual(["prefill"]);

        a.unmount();
        expect(a.snapshot.failures).toEqual([]);
        expect(a.snapshot.hasFlag("failed")).toBe(false);
    });

    it("un behavior écrit à la main qui attrape consigne lui-même, avec sa source", async () => {
        const catalog: IBehavior<string> = {
            onMount: async (ctx) => {
                try {
                    await Promise.reject(new Error("catalogue indisponible"));
                } catch (error) {
                    ctx.reportFailure(error, "catalog");
                }
                return undefined;
            },
        };
        const form = new FormController<{ a: string }>({ name: "p-failures-report" });
        const a = form.field("a", { behaviors: [catalog] });
        a.mount();
        form.mount();
        await wait(20);
        expect(a.snapshot.failures.map(({ scope, hook, source }) => ({ scope, hook, source })))
            .toEqual([{ scope: "behavior", hook: "onMount", source: "catalog" }]);
        expect(a.snapshot.hasFlag("failed")).toBe(true);
        // Géré par le behavior lui-même : rien dans `engineErrors`.
        expect(form.engineErrors).toEqual([]);
    });

    it("une passe périmée qui échoue ne rallume pas la failure qu'une réaction plus récente a remplacée", async () => {
        let calls = 0;
        const slow: IBehavior<string> = {
            onChange: () => {
                calls += 1;
                return calls === 1
                    ? wait(40).then(() => { throw new Error("tard, et faux"); })
                    : wait(5).then(() => undefined);
            },
        };
        const form = new FormController<{ a: string }>({ name: "p-failures-stale" });
        const a = form.field("a", { behaviors: [slow] });
        a.mount();
        form.mount();
        a.change("un");
        a.change("deux");
        await wait(80);
        // La seconde réaction a réussi : la première, retombée après, ne compte plus pour le champ…
        expect(a.snapshot.failures).toEqual([]);
        expect(a.snapshot.hasFlag("failed")).toBe(false);
        // …mais son rejet n'est pas perdu : il est routé vers le formulaire.
        expect(form.engineErrors.map((error) => error.kind)).toEqual(["hook-error"]);
    });

    it("une règle encore en vol au démontage ne consigne rien en retombant", async () => {
        class Remote extends IValidator<string> {
            protected validate(): Promise<void> {
                return wait(30).then(() => { throw new Error("réseau tombé"); });
            }
        }
        const form = new FormController<{ a: string }>({ name: "p-failures-unmount-run" });
        const a = form.field("a", { validator: new Remote() });
        a.mount();
        form.mount();
        a.change("x");
        a.unmount();
        await wait(60);
        expect(a.snapshot.failures).toEqual([]);
        expect(a.snapshot.hasFlag("failed")).toBe(false);
    });

    it("la failure d'une règle est remplacée par le run suivant, qu'un blur déclenche", async () => {
        class Flaky extends IValidator<string> {
            private calls = 0;
            protected validate(): void {
                this.calls += 1;
                if (this.calls === 1) {
                    throw new Error("première fois");
                }
            }
        }
        const form = new FormController<{ a: string }>({ name: "p-failures-rule-blur" });
        const a = form.field("a", { validator: new Flaky() });
        a.mount();
        form.mount();
        a.change("x");
        await wait(20);
        expect(a.snapshot.failures.map(({ scope, source }) => ({ scope, source }))).toEqual([{ scope: "validator", source: "Flaky" }]);
        a.blur();
        await wait(20);
        expect(a.snapshot.failures).toEqual([]);
        expect(a.snapshot.errors).toEqual([]);
    });
});
