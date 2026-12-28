import { describe, expect, it } from "vitest";
import {
    ACTIVITY_FLAGS,
    DebouncedValidator,
    ExternalValidator,
    BEHAVIOR_FLAGS,
    BehaviorState,
    FormController,
    FormSnapshot,
    MARKER_FLAGS,
    UiState,
    VALIDITY_FLAGS,
    IValidator,
    prefill,
    type FieldArray,
    type IBehavior,
    type ValidationReport,
} from "../src/index";
import { until, wait } from "./helpers";

/**
 * La surface de lecture, ce sont **deux fonctions et des flags**.
 *
 * Ce fichier tient la règle : `hasFlag` est le ET, `hasAny` le OU, le
 * vocabulaire est le même au champ et au formulaire, et ce qui était un booléen
 * dérivé se lit désormais par un flag — sans que l'arbitrage 24 bouge.
 */

/** Refuse tout ce qui n'est pas « ok ». */
class MustBeOk extends IValidator<string> {
    protected validate(value: string, report: ValidationReport): void {
        report.errorIf(value !== "ok", "doit valoir ok", { code: "not-ok" });
    }
}

describe("les deux fonctions", () => {
    it("hasFlag est un ET, hasAny un OU", async () => {
        const form = new FormController<{ a: string }>({ name: "f1" });
        const locking: IBehavior<string> = { onMount: (ctx) => ctx.state.lock() };
        const field = form.field("a", { behaviors: [locking] });
        field.mount();
        form.mount();
        await wait(10);

        // `locked` est là, `loading` non : le ET échoue, le OU passe.
        expect(field.snapshot.hasFlag("locked")).toBe(true);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.snapshot.hasFlag("locked", "loading")).toBe(false);
        expect(field.snapshot.hasAny("locked", "loading")).toBe(true);
        expect(field.snapshot.hasAny("loading", "invisible")).toBe(false);
    });

    it("sans argument, le ET est vrai et le OU est faux", () => {
        const form = new FormController<{ a: string }>({ name: "f1-vide" });
        const field = form.field("a", {});

        // Les neutres de chaque opération. Sans ça, un `hasFlag(...list)` sur une
        // liste vide se comporterait au hasard chez l'appelant.
        expect(field.snapshot.hasFlag()).toBe(true);
        expect(field.snapshot.hasAny()).toBe(false);
    });

    it("le formulaire répond aux mêmes deux fonctions", async () => {
        const form = new FormController<{ a: string }>({ name: "f2" });
        const field = form.field("a", { required: true });
        field.mount();
        form.mount();
        await wait(10);

        expect(form.getSnapshot().hasFlag("error", "idle")).toBe(true);
        expect(form.getSnapshot().hasAny("valid", "submitting")).toBe(false);

        field.change("rempli");
        await wait(20);
        expect(form.getSnapshot().hasFlag("valid", "idle")).toBe(true);
    });
});

describe("hasFlag(\"error\") remplace showError", () => {
    it("le champ touché et refusé allume error", async () => {
        const form = new FormController<{ a: string }>({ name: "f3" });
        const field = form.field("a", { validator: new MustBeOk() });
        field.mount();
        form.mount();
        field.change("non");
        await wait(20);

        expect(field.snapshot.hasFlag("error")).toBe(true);
        expect(field.snapshot.hasFlag("touched")).toBe(true);
    });

    it("le champ non touché ne l'allume pas, même refusé", async () => {
        const form = new FormController<{ a: string }>({ name: "f4" });
        const field = form.field("a", { initialValue: "non", validator: new MustBeOk() });
        field.mount();
        form.mount();
        await wait(20);

        // L'ancien `showError` était `validity === "error" && touched`. La
        // conjonction était morte : `resolveValidity` rend `pristine` tant qu'on
        // n'a pas touché, donc le flag `error` implique déjà `touched`.
        expect(field.snapshot.hasFlag("touched")).toBe(false);
        expect(field.snapshot.hasFlag("error")).toBe(false);
        expect(field.snapshot.hasFlag("pristine")).toBe(true);
        // Le verdict, lui, existe bel et bien.
        expect(field.snapshot.errors).toEqual(["doit valoir ok"]);
    });
});

describe("arbitrage 24 — un prefill n'allume rien, mais compte", () => {
    it("prérempli et faux : le champ reste pristine, le formulaire est en error", async () => {
        const form = new FormController<{ a: string }>({ name: "f5" });
        const field = form.field("a", {
            validator: new MustBeOk(),
            behaviors: [prefill<string>(async () => "cassé")],
        });
        field.mount();
        form.mount();
        await until(() => field.snapshot.value === "cassé");
        await wait(20);

        expect(field.snapshot.hasFlag("pristine")).toBe(true);
        expect(field.snapshot.hasFlag("error")).toBe(false);
        expect(form.getSnapshot().hasFlag("error")).toBe(true);
        expect(await form.submit()).toBe(false);
    });

    it("prérempli et correct : soumettable sans la moindre interaction", async () => {
        const form = new FormController<{ a: string }>({ name: "f6" });
        const field = form.field("a", {
            validator: new MustBeOk(),
            behaviors: [prefill<string>(async () => "ok")],
        });
        field.mount();
        form.mount();
        await until(() => field.snapshot.value === "ok");
        await wait(20);

        expect(field.snapshot.hasFlag("pristine")).toBe(true);
        expect(form.getSnapshot().hasFlag("valid", "idle")).toBe(true);
        expect(await form.submit()).toBe(true);
    });
});

describe("les flags d'interaction et d'obligation", () => {
    it("focused va et vient, touched reste", async () => {
        const form = new FormController<{ a: string }>({ name: "f7" });
        const field = form.field("a", {});
        field.mount();
        form.mount();
        await wait(10);

        expect(field.snapshot.hasAny("touched", "focused")).toBe(false);

        field.focus();
        expect(field.snapshot.hasFlag("focused")).toBe(true);
        expect(field.snapshot.hasFlag("touched")).toBe(false);

        field.blur();
        await wait(20);
        // Le passage marque touché (arbitrage 15) et rend le focus.
        expect(field.snapshot.hasFlag("focused")).toBe(false);
        expect(field.snapshot.hasFlag("touched")).toBe(true);

        field.reset();
        await wait(20);
        expect(field.snapshot.hasAny("touched", "focused")).toBe(false);
    });

    it("required suit la déclaration, mounted la présence", async () => {
        const form = new FormController<{ a: string }>({ name: "f8" });
        const field = form.field("a", { required: true });

        expect(field.snapshot.hasFlag("mounted")).toBe(false);
        field.mount();
        form.mount();
        await wait(10);
        expect(field.snapshot.hasFlag("mounted", "required")).toBe(true);

        field.update({ required: false });
        await wait(20);
        expect(field.snapshot.hasFlag("required")).toBe(false);

        field.unmount();
        expect(field.snapshot.hasFlag("mounted")).toBe(false);
    });

    it("une écriture programmatique ne marque pas touché (arbitrage 16)", async () => {
        const form = new FormController<{ a: string }>({ name: "f9" });
        const writer: IBehavior<string> = { onMount: (ctx) => { ctx.setValue("écrit"); } };
        const field = form.field("a", { behaviors: [writer] });
        field.mount();
        form.mount();
        await wait(20);

        expect(field.snapshot.value).toBe("écrit");
        expect(field.snapshot.hasFlag("touched")).toBe(false);
    });
});

describe("les flags de l'application", () => {
    it("un behavior pose et retire son propre flag", async () => {
        const form = new FormController<{ a: string }>({ name: "f10" });
        const skeleton: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton"));
                await wait(20);
                return ctx.state.unmark("skeleton");
            },
        };
        const field = form.field("a", { behaviors: [skeleton] });
        field.mount();
        form.mount();

        await until(() => field.snapshot.hasFlag("skeleton"));
        // Le moteur ne connaît pas le mot, et le transporte quand même.
        expect(field.snapshot.flags).toContain("skeleton");
        await until(() => !field.snapshot.hasFlag("skeleton"));
    });

    it("deux behaviors qui posent le même flag ne se marchent pas dessus", async () => {
        const form = new FormController<{ a: string }>({ name: "f11" });
        const mark = (delay: number): IBehavior<string> => ({
            onMount: async (ctx) => {
                ctx.push(ctx.state.mark("busy"));
                await wait(delay);
                return ctx.state.unmark("busy");
            },
        });
        const field = form.field("a", { behaviors: [mark(20), mark(80)] });
        field.mount();
        form.mount();

        await until(() => field.snapshot.hasFlag("busy"));
        await wait(45);
        // Le premier a fini, le second parle encore : l'union tient. C'est la
        // même règle que « un seul lock() verrouille ».
        expect(field.snapshot.hasFlag("busy")).toBe(true);
        await until(() => !field.snapshot.hasFlag("busy"), { timeout: 1000 });
    });
});

describe("les flags du formulaire", () => {
    it("loading remonte le travail en vol d'un champ", async () => {
        const form = new FormController<{ a: string }>({ name: "f12" });
        const slow: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(40);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [slow] });
        field.mount();
        form.mount();

        await until(() => form.getSnapshot().hasFlag("loading"));
        await until(() => !form.getSnapshot().hasFlag("loading"), { timeout: 1000 });
    });

    it("touched remonte dès qu'un champ a été touché", async () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f13" });
        const a = form.field("a", {});
        const b = form.field("b", {});
        a.mount();
        b.mount();
        form.mount();
        await wait(10);

        expect(form.getSnapshot().hasFlag("touched")).toBe(false);
        b.change("x");
        await wait(20);
        expect(form.getSnapshot().hasFlag("touched")).toBe(true);
    });

    it("le statut passe par submitting puis submitted", async () => {
        const form = new FormController<{ a: string }>({ name: "f14" });
        const field = form.field("a", {});
        field.mount();
        form.mount();
        await wait(10);

        expect(form.getSnapshot().hasFlag("idle")).toBe(true);
        const pending = form.submit();
        expect(form.getSnapshot().hasFlag("submitting")).toBe(true);
        expect(await pending).toBe(true);
        expect(form.getSnapshot().hasFlag("submitted")).toBe(true);
        expect(form.getSnapshot().hasFlag("idle")).toBe(false);
    });

    it("hasFlag(\"valid\", \"idle\") est vrai exactement quand la soumission peut partir", async () => {
        const form = new FormController<{ a: string }>({ name: "f15" });
        const field = form.field("a", { required: true });
        field.mount();
        form.mount();
        await wait(10);

        // Incomplet : le ET échoue, et la soumission échoue aussi.
        expect(form.getSnapshot().hasFlag("valid", "idle")).toBe(false);
        expect(await form.submit()).toBe(false);

        // Le refus a remis le statut à `idle` — le bouton redevient cliquable
        // dès que le champ est rempli.
        field.change("rempli");
        await wait(20);
        expect(form.getSnapshot().hasFlag("valid", "idle")).toBe(true);
        expect(await form.submit()).toBe(true);
    });

    it("un champ masqué ne pèse pas sur le verdict", async () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f16" });
        const hidden: IBehavior<string> = { onMount: (ctx) => ctx.state.hide() };
        form.field("a", { required: true, behaviors: [hidden] }).mount();
        form.field("b", { initialValue: "ok" }).mount();
        form.mount();
        await wait(20);

        // Masqué et obligatoire mais vide : il ne condamne pas la soumission.
        expect(form.getSnapshot().hasFlag("valid")).toBe(true);
    });

    it("un champ masqué entre dans le payload tant qu'il est monté", async () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f16b" });
        const hidden: IBehavior<string> = { onMount: (ctx) => ctx.state.hide() };
        form.field("a", { required: true, behaviors: [hidden] }).mount();
        form.field("b", { initialValue: "ok" }).mount();
        form.mount();
        await wait(20);

        // La visibilité n'est plus qu'un fait d'affichage pour le payload : `a`
        // reste dans `values` tant qu'il est monté (arbitrage 35).
        expect(Object.keys(form.getSnapshot().values)).toEqual(["a", "b"]);
    });
});

describe("le moteur garde ses mots", () => {
    it("mark refuse un flag du moteur au lieu de publier un état impossible", () => {
        const form = new FormController<{ a: string }>({ name: "f17" });
        const field = form.field("a", {});
        field.mount();

        // Sans la garde : `pristine` **et** `error` dans la même projection, et
        // un `loading` que rien ne peut éteindre puisque l'union ne se
        // soustrait pas.
        const state = field.snapshot.ui;
        expect(state.validity).toBe("pristine");

        const attempts = ["error", "valid", "pristine", "loading", "idle", "touched", "mounted", "submitting"];
        for (const flag of attempts) {
            expect(() => BehaviorState.neutral.mark(flag), flag).toThrow(/appartient au moteur/);
            expect(() => BehaviorState.neutral.unmark(flag), flag).toThrow(/appartient au moteur/);
        }
    });

    it("la disponibilité et les flags de l'application passent", () => {
        const base = BehaviorState.neutral;
        expect(base.mark("locked").has("locked")).toBe(true);
        expect(base.mark("skeleton").has("skeleton")).toBe(true);
        expect(base.mark("skeleton").unmark("skeleton").has("skeleton")).toBe(false);
    });

    it("un behavior qui tente le coup ne casse rien", async () => {
        const form = new FormController<{ a: string }>({ name: "f19" });
        const rogue: IBehavior<string> = { onMount: (ctx) => ctx.state.mark("error") };
        const field = form.field("a", { behaviors: [rogue] });
        field.mount();
        form.mount();
        await wait(20);

        // Le hook a levé, le moteur l'a signalé, et l'état publié reste sain.
        expect(field.snapshot.hasFlag("pristine")).toBe(true);
        expect(field.snapshot.hasFlag("error")).toBe(false);
    });
});

describe("ce qui est en vol finit toujours par être rendu", () => {
    it("recover() rend aussi les flags de l'application", async () => {
        const form = new FormController<{ a: string }>({ name: "f20" });
        const stuck: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading().mark("skeleton"));
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [stuck] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("skeleton"));

        field.recover();
        // Sans ça, la vue reste en squelette pour toujours : le behavior est
        // abandonné, son signal avorté, plus personne ne retirera le flag.
        expect(field.snapshot.hasFlag("skeleton")).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });

    it("un behavior qui rejette rend aussi les siens", async () => {
        const form = new FormController<{ a: string }>({ name: "f21" });
        const failing: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading().mark("skeleton"));
                await wait(10);
                throw new Error("boom");
            },
        };
        const field = form.field("a", { behaviors: [failing] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("skeleton"));
        await until(() => !field.snapshot.hasFlag("skeleton"), { timeout: 1000 });

        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });
});

describe("le formulaire dit vrai sur son travail", () => {
    it("un champ masqué qui charge garde le formulaire en loading", async () => {
        const form = new FormController<{ a: string }>({ name: "f22" });
        const hiddenLoad: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.hide().loading());
                await wait(40);
                return ctx.state.hide().idle();
            },
        };
        const field = form.field("a", { behaviors: [hiddenLoad] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("loading"));

        // « Masqué vaut absent » vaut pour la validité et le payload. Le travail
        // asynchrone, lui, est bien réel — et `submit()` l'attend.
        expect(form.isBusy).toBe(true);
        expect(form.getSnapshot().hasFlag("loading")).toBe(true);
    });

    it("le champ dit `submitting` pendant que le formulaire part", async () => {
        const form = new FormController<{ a: string }>({ name: "f23" });
        const slow: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(30);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [slow] });
        field.mount();
        form.mount();

        const pending = form.submit();
        await until(() => field.snapshot.hasFlag("submitting"));
        // Le verrou l'accompagne, sans se confondre avec lui : la vue peut
        // distinguer « le formulaire part » de « un behavior verrouille ».
        expect(field.snapshot.hasFlag("locked")).toBe(true);

        await pending;
        expect(field.snapshot.hasAny("submitting", "locked")).toBe(false);
    });

    it("une liste publie sa présence dès le montage, même vide", async () => {
        type Fields = { rows: FieldArray<{ label: string }> };
        const form = new FormController<Fields>({ name: "f24" });
        form.array("rows");
        form.mount();
        await wait(10);

        const rows = form.getSnapshot().arrays[0];
        // Sans notification au montage, le flag n'apparaissait qu'au premier
        // `append()` — une liste restée vide ne l'obtenait jamais.
        expect(rows?.ui.hasFlag("mounted")).toBe(true);

        form.unmount();
        expect(form.getSnapshot().arrays[0]?.ui.hasFlag("mounted")).toBe(false);
    });
});

describe("le focus ne survit pas au démontage", () => {
    it("un champ démonté pendant qu'il avait le focus ne le publie plus", async () => {
        const form = new FormController<{ a: string }>({ name: "f25" });
        const field = form.field("a", {});
        field.mount();
        form.mount();
        field.focus();
        expect(field.snapshot.hasFlag("focused")).toBe(true);

        field.unmount();
        await wait(10);
        expect(field.snapshot.hasAny("focused", "mounted")).toBe(false);
    });
});

describe("la garde ne casse pas ce qu'elle protège", () => {
    it("un onUnmount qui lève ne fait pas dérailler le démontage du formulaire", async () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f26" });
        const tidy: IBehavior<string> = {
            // Un no-op hier, une exception aujourd'hui : c'est précisément ce
            // que la garde a rendu atteignable.
            onUnmount: (ctx) => { ctx.state.unmark("touched"); },
        };
        const a = form.field("a", { behaviors: [tidy] });
        const b = form.field("b", {});
        a.mount();
        b.mount();
        form.mount();
        await wait(10);

        expect(() => form.unmount()).not.toThrow();
        // Le champ suivant est démonté lui aussi, et celui qui a levé publie
        // bien son démontage au lieu de rester en zombie.
        expect(b.isUnmounted).toBe(true);
        expect(a.snapshot.hasFlag("mounted")).toBe(false);
    });

    it("le constructeur refuse ce que mark refuse", () => {
        // Sinon la garde ne protégerait que la porte : un behavior *retourne*
        // une tranche, rien ne l'oblige à passer par les mutateurs.
        expect(() => new BehaviorState("idle", ["error"])).toThrow(/appartient au moteur/);
        expect(() => new BehaviorState("idle", ["loading"])).toThrow(/appartient au moteur/);
        expect(() => new BehaviorState("idle", ["submitting"])).toThrow(/appartient au moteur/);
        expect(() => new BehaviorState("idle", ["locked", "skeleton"])).not.toThrow();
    });

    it("la liste réservée se dérive du vocabulaire, elle ne le recopie pas", () => {
        // Un marqueur ajouté demain est réservé d'office. Sans ça, la garde
        // vieillit en silence.
        for (const flag of MARKER_FLAGS) {
            const allowed = BEHAVIOR_FLAGS.some((behaviorFlag) => behaviorFlag === flag);
            expect(BehaviorState.isReservedFlag(flag), flag).toBe(!allowed);
        }
        for (const flag of [...VALIDITY_FLAGS, ...ACTIVITY_FLAGS]) {
            expect(BehaviorState.isReservedFlag(flag), flag).toBe(true);
        }
        expect(BehaviorState.isReservedFlag("skeleton")).toBe(false);
    });

    it("un mot refusé dans un behavior asynchrone atterrit sur le formulaire, pas dans la console", async () => {
        const seen: string[] = [];
        const original = console.error;
        console.error = (...args: unknown[]) => { seen.push(args.map(String).join(" ")); };
        const form = new FormController<{ asyncGuard: string }>({ name: "f27" });
        try {
            const late: IBehavior<string> = {
                onMount: async (ctx) => {
                    ctx.push(ctx.state.mark("skeleton"));
                    await wait(10);
                    // "touched" appartient au moteur : la garde lève une
                    // EngineGuardError depuis un chemin asynchrone.
                    return ctx.state.mark("touched");
                },
            };
            const field = form.field("asyncGuard", { behaviors: [late] });
            field.mount();
            form.mount();
            await until(() => form.engineErrors.length > 0, { timeout: 1000 });
        } finally {
            console.error = original;
        }
        // Le moteur ne loggue plus : la garde violée est routée vers le
        // formulaire et classée guard-violation par `instanceof EngineGuardError`.
        expect(seen).toEqual([]);
        const [reported] = form.engineErrors;
        expect(reported?.scope).toBe("behavior");
        expect(reported?.kind).toBe("guard-violation");
        expect(reported?.field).toBe("asyncGuard");
        expect((reported?.error as Error).message).toMatch(/appartient au moteur/);
    });
});

describe("ce qu'on rend, c'est l'attente — et elle seule", () => {
    it("un fait posé hors de l'attente survit au rejet", async () => {
        const form = new FormController<{ a: string }>({ name: "f28" });
        const composite: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("premium"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().mark("skeleton"));
                await wait(10);
                throw new Error("réseau");
            },
        };
        const field = form.field("a", { behaviors: [composite] });
        field.mount();
        form.mount();
        await wait(10);
        expect(field.snapshot.hasFlag("premium")).toBe(true);

        field.change("x");
        await until(() => field.snapshot.hasFlag("skeleton"));
        await until(() => !field.snapshot.hasFlag("skeleton"), { timeout: 1000 });

        // `neutral` effaçait aussi `premium`, que personne ne remettrait :
        // `onMount` n'est pas rejoué.
        expect(field.snapshot.hasFlag("premium")).toBe(true);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });

    it("recover() suit la même règle", async () => {
        const form = new FormController<{ a: string }>({ name: "f29" });
        const composite: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("premium"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().mark("skeleton"));
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [composite] });
        field.mount();
        form.mount();
        await wait(10);
        field.change("x");
        await until(() => field.snapshot.hasFlag("skeleton"));

        field.recover();
        expect(field.snapshot.hasFlag("skeleton")).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.snapshot.hasFlag("premium")).toBe(true);
    });
});

describe("le loading du formulaire dit ce que la soumission attend", () => {
    it("un champ démonté en vol ne le laisse pas allumé", async () => {
        const form = new FormController<{ a: string }>({ name: "f30" });
        class SlowCheck extends IValidator<string> {
            protected async validate(value: string, report: ValidationReport): Promise<void> {
                await wait(10_000);
                report.errorIf(value === "", "jamais atteint");
            }
        }
        const field = form.field("a", { initialValue: "x", validator: new SlowCheck() });
        field.mount();
        form.mount();
        await until(() => form.getSnapshot().hasFlag("loading"));

        field.unmount();
        // Le démontage abandonne le validator : sans ça le champ restait en vol
        // pour toujours, plus rien ne pouvant l'arrêter.
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        // Et plus personne ne l'attend : `submit()` ne regarde que les champs
        // montés.
        expect(form.getSnapshot().hasFlag("loading")).toBe(false);
        expect(await form.submit()).toBe(true);
        expect(form.getSnapshot().hasFlag("loading")).toBe(false);
    });
});

describe("un champ monté pendant la soumission", () => {
    it("dit `submitting` comme les autres", async () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f31" });
        const slow: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(40);
                return ctx.state.idle();
            },
        };
        const a = form.field("a", { behaviors: [slow] });
        a.mount();
        form.mount();

        const pending = form.submit();
        await until(() => a.snapshot.hasFlag("submitting"));

        const b = form.field("b", {});
        b.mount();
        // Il n'était pas dans la liste figée à l'entrée de `submit()`, et niait
        // un fait que le formulaire affirmait.
        expect(b.snapshot.hasFlag("submitting", "locked")).toBe(true);

        await pending;
        expect(b.snapshot.hasAny("submitting", "locked")).toBe(false);
    });
});

describe("le périmètre du loading, sur l'agrégat seul", () => {
    const summary = (name: string, ui: UiState) => ({ name, value: undefined, ui, errors: [], failures: [] });

    it("un champ démonté en vol ne compte pas", () => {
        const snapshot = new FormSnapshot("p", "idle", [
            summary("a", new UiState("pristine", "loading", [])),
        ]);
        // Personne ne l'attend, et rien ne viendrait éteindre son activité.
        expect(snapshot.hasFlag("loading")).toBe(false);
    });

    it("un champ monté mais masqué compte", () => {
        const snapshot = new FormSnapshot("p", "idle", [
            summary("a", new UiState("pristine", "loading", ["mounted", "invisible"])),
        ]);
        // « Masqué vaut absent » vaut pour la validité et le payload, pas pour
        // le travail en vol : la convergence l'attend.
        expect(snapshot.hasFlag("loading")).toBe(true);
    });
});

describe("rendre l'attente, c'est rendre ce qu'elle a ajouté", () => {
    it("un flag retiré juste avant l'attente reste retiré après l'échec", async () => {
        const form = new FormController<{ country: string; region: string }>({ name: "f32" });
        const conditional: IBehavior<string> = {
            watch: ["country"],
            onMount: (ctx) => ctx.state.hide(),
            onDependencyChanged: async (ctx) => {
                // Il cesse d'être invisible **avant** d'attendre : c'est une
                // décision, pas un effet de l'attente.
                ctx.push(ctx.state.show().loading().lock());
                await wait(10);
                throw new Error("réseau tombé");
            },
        };
        const country = form.field("country", {});
        const region = form.field("region", { required: true, behaviors: [conditional] });
        country.mount();
        region.mount();
        form.mount();
        await wait(20);

        country.change("FR");
        await until(() => region.snapshot.hasFlag("loading"));
        await until(() => !region.snapshot.hasFlag("loading"), { timeout: 1000 });

        // Restaurer la tranche d'avant le remettait `invisible` : le champ
        // sortait du payload, et le formulaire se déclarait valide sans lui.
        expect(region.snapshot.hasFlag("invisible")).toBe(false);
        expect(region.snapshot.hasFlag("locked")).toBe(false);
        expect(Object.keys(form.getSnapshot().values)).toContain("region");
        expect(form.getSnapshot().hasFlag("valid")).toBe(false);
        expect(await form.submit()).toBe(false);
    });

    it("ce que l'attente a ajouté part, ce qui était là reste", async () => {
        const form = new FormController<{ a: string }>({ name: "f33" });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("premium"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().mark("skeleton"));
                await wait(10);
                throw new Error("boom");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("skeleton"));
        await until(() => !field.snapshot.hasFlag("skeleton"), { timeout: 1000 });

        expect(field.snapshot.hasFlag("premium")).toBe(true);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });

    it("un rejet tardif ne défait pas ce que recover() vient de rendre", async () => {
        const form = new FormController<{ a: string }>({ name: "f34" });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("premium"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().mark("skeleton"));
                await wait(40);
                throw new Error("trop tard");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);
        field.change("x");
        await until(() => field.snapshot.hasFlag("skeleton"));

        field.recover();
        expect(field.snapshot.hasFlag("premium")).toBe(true);

        // La promesse retombe après coup : elle appartient à une passe
        // supplantée et ne doit plus rien trancher.
        await wait(80);
        expect(field.snapshot.hasFlag("premium")).toBe(true);
        expect(field.snapshot.hasFlag("skeleton")).toBe(false);
    });

    it("un rejet tardif ne défait pas non plus un reset()", async () => {
        const form = new FormController<{ a: string }>({ name: "f35" });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("premium"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(40);
                throw new Error("trop tard");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);
        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));

        field.reset();
        await wait(20);
        expect(field.snapshot.hasFlag("premium")).toBe(true);

        await wait(80);
        expect(field.snapshot.hasFlag("premium")).toBe(true);
    });
});

describe("ce qui doit survivre à un démontage", () => {
    it("un onUnmount asynchrone qui rejette est routé vers le formulaire, le form vit", async () => {
        const form = new FormController<{ a: string }>({ name: "f36" });
        const messy: IBehavior<string> = {
            onUnmount: async () => {
                await wait(5);
                throw new Error("nettoyage raté");
            },
        };
        const field = form.field("a", { behaviors: [messy] });
        field.mount();
        form.mount();
        await wait(10);

        const original = console.error;
        const seen: string[] = [];
        console.error = (...args: unknown[]) => { seen.push(args.map(String).join(" ")); };
        try {
            field.unmount();
            // `invoke` ne couvre que le throw synchrone : sans `catch` sur le
            // retour, ce rejet était une promesse non rattrapée. Il est désormais
            // routé vers le formulaire après l'abort — le form vit, son tampon
            // le capte (trap C).
            await until(
                () => form.engineErrors.some((e) => (e.error as Error).message === "nettoyage raté"),
                { timeout: 1000 },
            );
        } finally {
            console.error = original;
        }
        expect(seen).toEqual([]);
        expect(field.isUnmounted).toBe(true);
        const reported = form.engineErrors.find((e) => (e.error as Error).message === "nettoyage raté");
        expect(reported?.scope).toBe("behavior");
        expect(reported?.kind).toBe("hook-error");
    });

    it("un champ retiré pendant la soumission est libéré lui aussi", async () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f37" });
        const slow: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(40);
                return ctx.state.idle();
            },
        };
        const a = form.field("a", { behaviors: [slow] });
        const b = form.field("b", {});
        a.mount();
        b.mount();
        form.mount();

        const pending = form.submit();
        await until(() => b.snapshot.hasFlag("submitting"));
        form.remove("b");

        await pending;
        // Il n'est plus dans la map : n'itérer que celle-ci le laissait
        // verrouillé pour toujours.
        expect(b.snapshot.hasAny("submitting", "locked")).toBe(false);
    });
});

describe("un validator différé reste joignable après un remontage", () => {
    it("un constat serveur arrive encore après démontage/remontage", async () => {
        const form = new FormController<{ a: string }>({ name: "f38" });
        const server = new ExternalValidator<string>();
        const field = form.field("a", {
            initialValue: "x",
            validator: new DebouncedValidator(server, 5),
        });
        field.mount();
        form.mount();
        field.change("x1");
        server.set([{ message: "déjà pris", severity: "error" }]);
        await until(() => field.snapshot.errors.includes("déjà pris"), { timeout: 1000 });

        field.unmount();
        field.mount();
        await wait(20);
        field.change("x2");
        await wait(30);
        server.set([{ message: "encore pris", severity: "error" }]);

        // `detach()` coupait l'abonnement sans jamais le rétablir : sous
        // StrictMode, tout champ monté deux fois devenait sourd aux erreurs
        // serveur.
        await until(() => field.snapshot.errors.includes("encore pris"), { timeout: 2000 });
    });
});

describe("une passe supplantée n'écrit plus rien", () => {
    it("un push qui retombe après recover() ne rallume pas loading", async () => {
        const form = new FormController<{ a: string }>({ name: "f39", settleTimeout: 80 });
        const twoPhase: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().lock());
                await wait(200);
                // Seconde phase — un retry, un lookup chaîné. Elle retombe
                // après que la convergence a expiré et appelé `recover()`.
                ctx.push(ctx.state.loading().lock());
                await wait(50);
                return ctx.state.idle().unlock();
            },
        };
        const field = form.field("a", { behaviors: [twoPhase] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));
        await form.submit();
        await wait(400);

        // La garde ne couvrait que la sortie de la passe : `push` pouvait
        // encore allumer `loading`, et `release` — écarté par le jeton — ne
        // venait plus l'éteindre. Le champ restait occupé pour toujours, donc
        // toute soumission suivante échouait.
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.isBusy).toBe(false);
        expect(await form.submit()).toBe(true);
    });

    it("une valeur qui retombe après reset() n'est plus écrite", async () => {
        const form = new FormController<{ a: string }>({ name: "f40" });
        const slow: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(60);
                ctx.setValue("Paris");
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [slow] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("75001");
        await until(() => field.snapshot.hasFlag("loading"));
        field.reset();

        await wait(120);
        // « Annuler » puis la valeur qui réapparaît toute seule.
        expect(field.snapshot.value).toBe(undefined);
    });
});

describe("rien ne fait dérailler le démontage", () => {
    it("un onUnmount qui rend un thenable sans catch", async () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f41" });
        const exotic: IBehavior<string> = {
            // `isPromise` ne teste que `then` : appeler `.catch` dessus levait
            // depuis `unmount()` lui-même.
            onUnmount: () => ({ then: (_: unknown, reject: (e: unknown) => void) => { reject(new Error("bim")); } }) as never,
        };
        const a = form.field("a", { behaviors: [exotic] });
        const b = form.field("b", {});
        a.mount();
        b.mount();
        form.mount();
        await wait(10);

        const original = console.error;
        const seen: string[] = [];
        console.error = (...args: unknown[]) => { seen.push(args.map(String).join(" ")); };
        try {
            expect(() => form.unmount()).not.toThrow();
        } finally {
            console.error = original;
        }
        // Le moteur ne loggue plus : le rejet du thenable est routé vers le
        // formulaire, jamais écrit dans la console.
        expect(seen).toEqual([]);
        expect(b.isUnmounted).toBe(true);
        expect(a.snapshot.hasFlag("mounted")).toBe(false);
    });
});

describe("un rejet sans attente ne rase rien", () => {
    it("un hook async qui échoue sans jamais pousser garde sa tranche", async () => {
        const form = new FormController<{ kind: string; extra: string }>({ name: "f42" });
        const audited: IBehavior<string> = {
            onMount: (ctx) => ctx.state.hide().mark("audit"),
            onChange: async () => {
                // Aucun `ctx.push` : le cas de loin le plus courant.
                await wait(10);
                throw new Error("audit indisponible");
            },
        };
        const kind = form.field("kind", {});
        const extra = form.field("extra", { required: true, behaviors: [audited] });
        kind.mount();
        extra.mount();
        form.mount();
        await wait(20);
        expect(extra.snapshot.hasFlag("invisible", "audit")).toBe(true);
        expect(form.getSnapshot().hasFlag("valid")).toBe(true);

        extra.change("x");
        await wait(60);

        // Sans attente enregistrée il n'y a rien à rendre : raser la tranche
        // faisait réapparaître un champ que le behavior avait masqué. La tranche
        // survit donc — `invisible` et `audit` tiennent. Le champ reste masqué
        // mais, étant monté, entre bien dans le payload (arbitrage 35) sans pour
        // autant condamner la soumission.
        expect(extra.snapshot.hasFlag("invisible", "audit")).toBe(true);
        expect(Object.keys(form.getSnapshot().values)).toContain("extra");
        expect(form.getSnapshot().hasFlag("valid")).toBe(true);
    });
});

describe("rendre l'attente, référence prise avant le hook", () => {
    it("un skeleton poussé sans loading est rendu quand l'appel échoue", async () => {
        const form = new FormController<{ a: string }>({ name: "f43" });
        const profile: IBehavior<string> = {
            // Le motif de `parity.test.ts` : on marque, on n'allume pas
            // `loading`. S'indexer sur le passage à `loading` ratait ce cas.
            onMount: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton"));
                await wait(15);
                throw new Error("profil indisponible");
            },
        };
        const field = form.field("a", { behaviors: [profile] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("skeleton"));
        await until(() => !field.snapshot.hasFlag("skeleton"), { timeout: 1000 });
    });

    it("un masquage pris pendant un appel sans loading est rendu, et le champ repèse", async () => {
        const form = new FormController<{ pays: string; tva: string }>({ name: "f44" });
        const check: IBehavior<string> = {
            watch: ["pays"],
            onDependencyChanged: async (ctx) => {
                ctx.push(ctx.state.hide().lock());
                await wait(15);
                throw new Error("service TVA HS");
            },
        };
        const pays = form.field("pays", {});
        const tva = form.field("tva", { required: true, behaviors: [check] });
        pays.mount();
        tva.mount();
        form.mount();
        await wait(20);

        pays.change("FR");
        await until(() => tva.snapshot.hasFlag("invisible"));
        await until(() => !tva.snapshot.hasFlag("invisible"), { timeout: 1000 });

        // Sans ça, le champ obligatoire sortait du payload et le formulaire
        // partait sans sa valeur.
        expect(tva.snapshot.hasFlag("locked")).toBe(false);
        expect(form.getSnapshot().hasFlag("valid")).toBe(false);
        expect(await form.submit()).toBe(false);
    });

    it("un hook synchrone n'écrase pas la référence d'une attente en cours", async () => {
        const form = new FormController<{ a: string }>({ name: "f45", settleTimeout: 40 });
        const hiding: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading().hide());
                await wait(10_000);
                return ctx.state.idle();
            },
            // Appelé par la soumission, juste avant que la convergence n'expire.
            onSubmit: (ctx) => ctx.state,
        };
        const field = form.field("a", { initialValue: "gardée", behaviors: [hiding] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("invisible"));

        expect(await form.submit()).toBe(false);
        // La référence doit rester celle de l'attente, pas l'état masqué que
        // `onSubmit` a traversé.
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ a: "gardée" });
    });
});

describe("supplanter une passe ne rend pas muet le voisin", () => {
    it("un behavior sans rien en vol écrit encore après un recover()", async () => {
        const form = new FormController<{ slow: string; ville: string }>({
            name: "f46",
            settleTimeout: 40,
        });
        const stuck: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const quiet: IBehavior<string> = {
            // Il n'allume jamais `loading` : la convergence ne l'attend pas, et
            // `recover()` n'a rien à lui reprendre.
            onMount: async (ctx) => {
                await wait(120);
                ctx.setValue("Paris");
            },
        };
        const slow = form.field("slow", { behaviors: [stuck] });
        const ville = form.field("ville", { behaviors: [quiet] });
        slow.mount();
        ville.mount();
        form.mount();

        // La convergence expire : `recover()` passe sur **tous** les champs
        // montés. Un compteur de champ rendait le voisin muet pour toujours.
        expect(await form.submit()).toBe(false);
        await until(() => ville.snapshot.value === "Paris", { timeout: 1000 });
    });
});

describe("les trois cas limites de la restitution", () => {
    it("une attente ouverte sans promesse est rendue aussi", async () => {
        const form = new FormController<{ a: string }>({ name: "f47", settleTimeout: 40 });
        const stuck: IBehavior<string> = {
            // Synchrone : il *retourne* `loading`, il n'attend rien. Aucune
            // entrée n'est enregistrée, et `recover()` doit malgré tout rendre
            // ce qu'il a pris — sinon le champ reste masqué et occupé à vie.
            onMount: (ctx) => ctx.state.loading().hide(),
        };
        const field = form.field("a", { initialValue: "gardée", behaviors: [stuck] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("invisible"));

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasAny("invisible", "loading")).toBe(false);
    });

    it("une seconde passe n'écrase pas la référence de la première", async () => {
        const form = new FormController<{ a: string }>({ name: "f48" });
        let call = 0;
        const twice: IBehavior<string> = {
            onChange: async (ctx) => {
                call += 1;
                if (call === 1) {
                    ctx.push(ctx.state.mark("busy"));
                    await wait(20);
                    throw new Error("première passe HS");
                }
                await wait(60);
                return ctx.state;
            },
        };
        const field = form.field("a", { behaviors: [twice] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("busy"));
        // La seconde part pendant que la première est encore en vol.
        field.change("y");

        await wait(150);
        // Si la seconde avait écrasé la référence, `busy` — posé par la
        // première — aurait été considéré comme acquis, et serait resté.
        expect(field.snapshot.hasFlag("busy")).toBe(false);
    });

    it("recover() ne supplante que le behavior qu'il sauve, pas ses voisins", async () => {
        const form = new FormController<{ a: string }>({ name: "f49", settleTimeout: 40 });
        const stuck: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const quiet: IBehavior<string> = {
            // Même champ, autre behavior : il n'allume jamais `loading`, donc
            // `recover()` n'a rien à lui reprendre.
            onMount: async (ctx) => {
                await wait(120);
                ctx.setValue("écrit après recover");
            },
        };
        const field = form.field("a", { behaviors: [stuck, quiet] });
        field.mount();
        form.mount();

        expect(await form.submit()).toBe(false);
        await until(() => field.snapshot.value === "écrit après recover", { timeout: 1000 });
    });
});

describe("la comptabilité d'une attente suit chaque écriture", () => {
    it("une passe qui ne rend rien libère quand même sa référence", async () => {
        const form = new FormController<{ pays: string; siret: string }>({ name: "f50" });
        const behavior: IBehavior<string> = {
            watch: ["pays"],
            // L'idiome dominant : `async` sans `return`. La passe résout
            // `undefined`, et son entrée doit malgré tout être rendue.
            onMount: async (ctx) => {
                ctx.push(ctx.state.hide());
                await wait(10);
            },
            onDependencyChanged: async (ctx) => {
                // Rien de synchrone avant le premier `await` : un `push` ici
                // nettoierait la référence périmée par un autre chemin, et
                // masquerait le défaut.
                await wait(5);
                ctx.push(ctx.state.mark("checking"));
                await wait(10);
                throw new Error("annuaire HS");
            },
        };
        const pays = form.field("pays", {});
        const siret = form.field("siret", { required: true, behaviors: [behavior] });
        pays.mount();
        siret.mount();
        form.mount();
        await wait(30);
        expect(siret.snapshot.hasFlag("invisible")).toBe(true);
        expect(form.getSnapshot().hasFlag("valid")).toBe(true);

        pays.change("FR");
        await until(() => siret.snapshot.hasFlag("checking"));
        await until(() => !siret.snapshot.hasFlag("checking"), { timeout: 1000 });

        // Une référence périmée faisait ressusciter le champ masqué : il
        // redevenait obligatoire et vide, et le formulaire était condamné.
        expect(siret.snapshot.hasFlag("invisible")).toBe(true);
        expect(form.getSnapshot().hasFlag("valid")).toBe(true);
    });

    it("un onSubmit asynchrone n'écrase pas la référence d'une attente ouverte sans promesse", async () => {
        const form = new FormController<{ a: string }>({ name: "f51", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.loading().hide(),
            onSubmit: async () => { await wait(1); },
        };
        const field = form.field("a", { required: true, initialValue: "gardée", behaviors: [behavior] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("invisible"));

        expect(await form.submit()).toBe(false);
        // Le champ doit revenir, et sa valeur rester dans le payload : sinon le
        // formulaire part vide en se croyant valide.
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(await form.submit()).toBe(true);
        expect(form.getSnapshot().values).toEqual({ a: "gardée" });
    });

    it("une attente ouverte par un hook synchrone garde ses faits permanents", async () => {
        const form = new FormController<{ a: string }>({ name: "f52", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.readOnly().mark("imported"),
            onChange: (ctx) => {
                // Travail détaché : il retourne `loading` sans rendre de
                // promesse — le motif de `parity.test.ts`.
                void wait(10_000);
                return ctx.state.loading();
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);
        expect(field.snapshot.hasFlag("readonly", "imported")).toBe(true);

        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));
        expect(await form.submit()).toBe(false);

        // `recover()` doit rendre l'attente sans emporter ce que le montage
        // avait posé.
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.snapshot.hasFlag("readonly", "imported")).toBe(true);
    });

    it("la passe la plus rapide n'emporte pas la référence de la plus lente", async () => {
        const form = new FormController<{ a: string }>({ name: "f53" });
        let call = 0;
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.readOnly().mark("imported"),
            onChange: async (ctx) => {
                call += 1;
                if (call === 1) {
                    await wait(5);
                    ctx.push(ctx.state.mark("busy"));
                    await wait(80);
                    throw new Error("passe lente HS");
                }
                await wait(10);
                return ctx.state;
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        field.change("y");
        await wait(200);

        // La rapide retombe d'abord. Si elle effaçait la référence de la lente,
        // le rejet de celle-ci n'aurait plus rien à quoi se comparer : `busy`
        // resterait posé, et les faits du montage seraient rasés.
        expect(field.snapshot.hasFlag("busy")).toBe(false);
        expect(field.snapshot.hasFlag("readonly", "imported")).toBe(true);
    });

    it("un accesseur `then` piégé ne fait dérailler aucun hook", () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f54" });
        const trapped: IBehavior<string> = {
            onMount: () => ({ get then() { throw new Error("piégé"); } }) as never,
        };
        const a = form.field("a", { behaviors: [trapped] });
        const b = form.field("b", {});
        a.mount();
        b.mount();

        expect(() => form.mount()).not.toThrow();
        expect(b.snapshot.hasFlag("mounted")).toBe(true);
    });
});

describe("la référence appartient à la passe", () => {
    it("un préfixe synchrone à deux push ne se vole pas sa propre référence", async () => {
        const form = new FormController<{ a: string }>({ name: "f55" });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("imported"),
            onChange: async (ctx) => {
                // Deux écritures avant le premier `await` : le second `push`
                // allume `loading`, et c'est lui qui posait la référence — avec
                // le masquage du premier déjà appliqué.
                ctx.push(ctx.state.hide());
                ctx.push(ctx.state.hide().loading());
                await wait(20);
                throw new Error("HS");
            },
        };
        const field = form.field("a", { required: true, behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("invisible"));
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });

        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(field.snapshot.hasFlag("imported")).toBe(true);
        expect(form.getSnapshot().values).toEqual({ a: "x" });
    });

    it("un travail détaché qui masque puis retourne loading est rendu entier", async () => {
        const form = new FormController<{ a: string }>({ name: "f56", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: (ctx) => {
                ctx.push(ctx.state.hide());
                void wait(10_000);
                return ctx.state.hide().loading();
            },
        };
        const field = form.field("a", { required: true, behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("invisible"));
        expect(await form.submit()).toBe(false);

        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ a: "x" });
    });

    it("un remontage pendant une passe en vol ne vole pas la passe suivante", async () => {
        const form = new FormController<{ a: string }>({ name: "f57" });
        const behavior: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.hide());
                await wait(60);
                throw new Error("annuaire HS");
            },
        };
        const field = form.field("a", { required: true, initialValue: "gardée", behaviors: [behavior] });

        // Le cycle de StrictMode : monter, démonter, remonter.
        field.mount();
        field.unmount();
        field.mount();
        form.mount();
        await wait(200);

        // La passe abandonnée retombait après le vidage et fermait la passe
        // vivante : sa restitution partait alors sans référence.
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ a: "gardée" });
    });

    it("recover() n'immobilise pas la référence des passes suivantes", async () => {
        const form = new FormController<{ pays: string; siret: string }>({
            name: "f58",
            settleTimeout: 40,
        });
        const annuaire: IBehavior<string> = {
            watch: ["pays"],
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
            onDependencyChanged: (ctx) => ctx.state.hide(),
        };
        const pays = form.field("pays", {});
        const siret = form.field("siret", { required: true, behaviors: [annuaire] });
        pays.mount();
        siret.mount();
        form.mount();
        await until(() => siret.snapshot.hasFlag("loading"));

        // La convergence expire : `recover()` abandonne la passe en vol.
        expect(await form.submit()).toBe(false);

        pays.change("BE");
        await wait(30);
        // Le masquage vient d'une passe **postérieure** au recover : une
        // référence figée le rasait, et le formulaire devenait insoumettable.
        expect(siret.snapshot.hasFlag("invisible")).toBe(true);
        expect(form.getSnapshot().hasFlag("valid")).toBe(true);
        expect(await form.submit()).toBe(true);
    });

    it("un thenable dont then lève ne fait dérailler aucun hook, et est routé", () => {
        const form = new FormController<{ a: string; b: string }>({ name: "f59" });
        const trapped: IBehavior<string> = {
            onMount: () => ({ then: () => { throw new Error("then piégé"); } }) as never,
        };
        const a = form.field("a", { behaviors: [trapped] });
        const b = form.field("b", {});

        const original = console.error;
        const seen: string[] = [];
        console.error = (...args: unknown[]) => { seen.push(args.map(String).join(" ")); };
        try {
            // Le spy couvre les montages : c'est `a.mount()` qui déclenche le
            // thenable piégé, et le moteur ne doit toucher la console à aucun
            // moment.
            a.mount();
            b.mount();
            expect(() => form.mount()).not.toThrow();
        } finally {
            console.error = original;
        }
        expect(seen).toEqual([]);
        expect(b.snapshot.hasFlag("mounted")).toBe(true);
        // Routé vers le formulaire au lieu d'être journalisé.
        expect(form.engineErrors.length).toBeGreaterThan(0);
    });
});

describe("recover() ferme ce qu'il abandonne", () => {
    it("une passe abandonnée ne sert plus de référence à la suivante", async () => {
        const form = new FormController<{ pays: string; siret: string }>({
            name: "f60",
            settleTimeout: 40,
        });
        const annuaire: IBehavior<string> = {
            watch: ["pays"],
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
            // Un fait posé hors de toute attente, entre les deux abandons.
            onFocus: (ctx) => ctx.state.mark("kept"),
            onDependencyChanged: async (ctx) => {
                ctx.push(ctx.state.loading().mark("phase2"));
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const pays = form.field("pays", {});
        const siret = form.field("siret", { behaviors: [annuaire] });
        pays.mount();
        siret.mount();
        form.mount();
        await until(() => siret.snapshot.hasFlag("loading"));

        expect(await form.submit()).toBe(false);
        siret.focus();
        expect(siret.snapshot.hasFlag("kept")).toBe(true);

        pays.change("FR");
        await until(() => siret.snapshot.hasFlag("phase2"));
        expect(await form.submit()).toBe(false);

        // Si la passe du montage restait ouverte, c'est **elle** qui aurait
        // servi de référence : `kept`, posé après elle, aurait été rasé.
        expect(siret.snapshot.hasFlag("phase2")).toBe(false);
        expect(siret.snapshot.hasFlag("kept")).toBe(true);
    });
});

describe("fermer une passe, c'est fermer la bonne", () => {
    it("la plus ancienne qui retombe d'abord ne ferme pas celle qui attend encore", async () => {
        const form = new FormController<{ a: string }>({ name: "f61", settleTimeout: 60 });
        let call = 0;
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                call += 1;
                if (call === 1) {
                    ctx.push(ctx.state.mark("A"));
                    await wait(20);
                    return;
                }
                ctx.push(ctx.state.loading().mark("B"));
                await wait(10_000);
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await wait(5);
        field.change("y");
        await until(() => field.snapshot.hasFlag("B"));
        // La première retombe pendant que la seconde attend encore.
        await wait(40);

        expect(await form.submit()).toBe(false);
        // Fermer « la dernière » au lieu de « celle-ci » laissait la passe du
        // premier appel servir de référence : `A`, qu'elle avait posé avant que
        // la seconde ne démarre, disparaissait avec elle.
        expect(field.snapshot.hasFlag("A")).toBe(true);
        expect(field.snapshot.hasFlag("B")).toBe(false);
    });
});

describe("une passe ne reste ouverte que si elle a ouvert l'attente", () => {
    it("un focus pendant un appel ne laisse pas de passe fantôme", async () => {
        const form = new FormController<{ siret: string }>({ name: "f62", settleTimeout: 40 });
        const annuaire: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading().hide());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("siret", {
            required: true,
            initialValue: "42",
            behaviors: [annuaire],
        });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("invisible"));

        // Chaque interaction dispatche une passe pour **chaque** behavior, même
        // quand il n'implémente pas le hook. Les laisser ouvertes donnait à
        // `recover()` un fantôme comme référence.
        field.focus();
        field.blur();
        await wait(10);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ siret: "42" });
    });

    it("mille interactions pendant un appel ne retiennent rien", async () => {
        const form = new FormController<{ a: string }>({ name: "f63", settleTimeout: 40 });
        const stuck: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [stuck] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("loading"));

        for (let i = 0; i < 1000; i += 1) {
            field.focus();
            field.blur();
        }
        await wait(10);

        // Une passe fantôme par interaction, c'est une `BehaviorState` retenue
        // par interaction sur un formulaire qui ne se démonte pas.
        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });

    it("un fait posé hors de la passe abandonnée survit au recover", async () => {
        const form = new FormController<{ a: string }>({ name: "f64", settleTimeout: 40 });
        const stuck: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const marker: IBehavior<string> = {
            onFocus: (ctx) => ctx.state.mark("verified"),
        };
        const field = form.field("a", { behaviors: [stuck, marker] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("loading"));
        field.focus();
        expect(field.snapshot.hasFlag("verified")).toBe(true);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasFlag("verified")).toBe(true);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });
});

describe("une attente allumée hors de toute passe est rendue aussi", () => {
    it("un push venu d'une source externe garde une référence", async () => {
        const form = new FormController<{ siret: string }>({ name: "f65", settleTimeout: 40 });
        const external: { notify?: () => void } = {};
        const subscribed: IBehavior<string> = {
            // `ctx.push` s'utilise après coup : l'attente n'appartient alors à
            // aucun hook.
            onMount: (ctx) => {
                external.notify = () => ctx.push(ctx.state.loading().hide());
                return ctx.state.mark("abonné");
            },
        };
        const field = form.field("siret", {
            required: true,
            initialValue: "42",
            behaviors: [subscribed],
        });
        field.mount();
        form.mount();
        await wait(20);

        external.notify?.();
        await until(() => field.snapshot.hasFlag("invisible"));

        expect(await form.submit()).toBe(false);
        // Sans référence, `recover()` n'avait rien à quoi comparer : il ne
        // rendait rien, et le formulaire partait vide.
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(field.snapshot.hasFlag("abonné")).toBe(true);
        expect(form.getSnapshot().values).toEqual({ siret: "42" });
    });
});

describe("une passe qui échoue n'éteint pas celle qui travaille encore", () => {
    it("le formulaire reste occupé tant qu'une passe sœur est en vol", async () => {
        const form = new FormController<{ a: string }>({ name: "f66" });
        let call = 0;
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                call += 1;
                if (call === 1) {
                    ctx.push(ctx.state.loading());
                    await wait(20);
                    throw new Error("première HS");
                }
                ctx.push(ctx.state.loading());
                await wait(120);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await wait(5);
        field.change("y");
        await wait(60);

        // La première a rejeté ; la seconde travaille encore.
        expect(field.isBusy).toBe(true);
        expect(field.snapshot.hasFlag("loading")).toBe(true);
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
    });
});

describe("deux passes ouvertes : laquelle fait référence", () => {
    it("un fantôme ouvert pendant un premier appel ne sert pas de référence au second", async () => {
        const form = new FormController<{ siret: string }>({ name: "f67", settleTimeout: 40 });
        const annuaire: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.loading().hide());
                await wait(20);
                return ctx.state.idle().show();
            },
            onFocus: (ctx) => ctx.state,
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().hide());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("siret", { required: true, behaviors: [annuaire] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("invisible"));

        // Le fantôme s'ouvre pendant le **premier** appel, donc avec `invisible`
        // déjà posé. Le premier appel se termine ; le second reste en vol.
        field.focus();
        await until(() => !field.snapshot.hasFlag("invisible"), { timeout: 1000 });

        field.change("42");
        await until(() => field.snapshot.hasFlag("invisible"));
        expect(await form.submit()).toBe(false);

        // Si le fantôme était resté ouvert, c'est lui — le plus ancien — qui
        // aurait fait référence, et son `invisible` aurait été conservé.
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ siret: "42" });
    });

    it("une attente détachée terminée ne sert pas de référence à la suivante", async () => {
        const form = new FormController<{ a: string }>({ name: "f68", settleTimeout: 40 });
        const external: { start?: () => void; stop?: () => void } = {};
        const subscribed: IBehavior<string> = {
            onMount: (ctx) => {
                external.start = () => ctx.push(ctx.state.loading().hide());
                external.stop = () => ctx.push(ctx.state.idle().show());
                return ctx.state;
            },
            onFocus: (ctx) => ctx.state.mark("verified"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().hide());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [subscribed] });
        field.mount();
        form.mount();
        await wait(20);

        external.start?.();
        await until(() => field.snapshot.hasFlag("invisible"));
        external.stop?.();
        await until(() => !field.snapshot.hasFlag("invisible"), { timeout: 1000 });

        field.focus();
        expect(field.snapshot.hasFlag("verified")).toBe(true);

        field.change("x");
        await until(() => field.snapshot.hasFlag("invisible"));
        expect(await form.submit()).toBe(false);

        // La détachée date d'avant `verified` : la garder ouverte l'aurait fait
        // servir de référence, et `verified` aurait disparu.
        expect(field.snapshot.hasFlag("verified")).toBe(true);
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
    });

    it("recover rend contre la plus ancienne des passes encore ouvertes", async () => {
        const form = new FormController<{ a: string }>({ name: "f69", settleTimeout: 40 });
        let call = 0;
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                call += 1;
                ctx.push(call === 1 ? ctx.state.loading().mark("P") : ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("P"));
        field.change("y");
        await wait(10);

        expect(await form.submit()).toBe(false);
        // `P` a été posé par la première passe : la rendre, c'est le retirer.
        // Se référer à la seconde — pour qui `P` était déjà là — le garderait.
        expect(field.snapshot.hasFlag("P")).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });
});

describe("une attente a toujours un titulaire", () => {
    it("un rejet ne laisse pas le champ occupé à cause d'une passe discrète", async () => {
        const form = new FormController<{ a: string }>({ name: "f70" });
        const behavior: IBehavior<string> = {
            // Discret : il attend sans jamais allumer `loading` — un
            // pré-chargement, un `setOptions` tardif.
            onMount: async (ctx) => {
                await wait(60);
                ctx.setOptions([{ value: "x", label: "x" }]);
            },
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10);
                throw new Error("HS");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("x");
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
        // Compter les passes ouvertes au lieu des attentes détenues faisait
        // publier ici un `loading` que personne n'éteindrait : spinner à vie et
        // soumission qui part pour tout le `settleTimeout`.
        expect(field.isBusy).toBe(false);

        await wait(80);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.isBusy).toBe(false);
    });

    it("un travail détaché éteint par un abonnement ne laisse pas de fantôme", async () => {
        const form = new FormController<{ a: string }>({ name: "f71", settleTimeout: 200 });
        const external: { stop?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.stop = () => ctx.push(ctx.state.idle());
                return ctx.state.loading();
            },
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10);
                throw new Error("HS");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("loading"));

        external.stop?.();
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
        expect(field.isBusy).toBe(false);

        field.change("x");
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
        // La passe du montage, ouverte par un hook synchrone, n'était refermée
        // par personne : elle passait pour une sœur au travail.
        expect(field.isBusy).toBe(false);
        expect(await form.submit()).toBe(true);
    });

    it("une écriture d'abonnement pendant une passe sans avis garde une référence", async () => {
        const form = new FormController<{ siret: string }>({ name: "f72", settleTimeout: 40 });
        const external: { start?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.start = () => ctx.push(ctx.state.loading().hide());
                return ctx.state;
            },
            // Asynchrone et sans avis : il ne reprendra pas l'attente à son compte.
            onChange: async () => { await wait(200); },
        };
        const field = form.field("siret", {
            required: true,
            initialValue: "42",
            behaviors: [behavior],
        });
        field.mount();
        form.mount();
        await wait(20);

        field.change("42");
        external.start?.();
        await until(() => field.snapshot.hasFlag("invisible"));

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ siret: "42" });
    });

    it("un changement d'avant montage ne laisse pas d'attente orpheline", async () => {
        const form = new FormController<{ siret: string }>({ name: "f73", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().hide());
                await wait(200);
                return ctx.state.idle();
            },
        };
        const field = form.field("siret", { required: true, behaviors: [behavior] });
        // `change()` avant le montage : la passe part, le montage renouvelle le
        // contexte, et elle sortait sans que personne ne reprenne son attente.
        field.change("42");
        field.mount();
        form.mount();
        await wait(30);
        expect(field.snapshot.hasFlag("invisible")).toBe(true);

        // La convergence expire : quelle que soit l'issue de cette
        // soumission-là, le champ ne doit pas rester masqué et hors payload.
        await form.submit();
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ siret: "42" });
        expect(await form.submit()).toBe(true);
    });

    it("un fantôme du même behavior ne sert plus de référence à recover()", async () => {
        const form = new FormController<{ a: string }>({ name: "f74", settleTimeout: 40 });
        const external: { stop?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.stop = () => ctx.push(ctx.state.idle());
                return ctx.state.loading();
            },
            onFocus: (ctx) => ctx.state.mark("verified"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("loading"));
        external.stop?.();
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });

        field.focus();
        expect(field.snapshot.hasFlag("verified")).toBe(true);

        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));
        expect(await form.submit()).toBe(false);

        // La passe du montage étant la plus ancienne, `recover()` rendait contre
        // elle et effaçait ce qui avait été posé après.
        expect(field.snapshot.hasFlag("verified")).toBe(true);
    });
});

describe("une attente devenue orpheline est réadoptée", () => {
    it("la passe qui la tenait retombe sans avis, l'attente reste rendue", async () => {
        const form = new FormController<{ siret: string }>({ name: "f75", settleTimeout: 40 });
        const external: { start?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.start = () => ctx.push(ctx.state.loading().hide());
                return ctx.state;
            },
            // Asynchrone, et sans avis : sa promesse retombe sans rien rendre.
            onChange: async () => { await wait(30); },
        };
        const field = form.field("siret", { required: true, behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("42");
        external.start?.();
        await until(() => field.snapshot.hasFlag("invisible"));

        // On attend que la passe retombe : l'attente n'a plus de titulaire.
        await wait(60);
        expect(field.snapshot.hasFlag("invisible")).toBe(true);

        expect(await form.submit()).toBe(false);
        // Sans réadoption, `recover()` n'avait plus rien à quoi comparer : il
        // rendait contre l'état courant, c'est-à-dire ne rendait rien.
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ siret: "42" });
    });

    it("un titulaire qui a rendu son attente ne la retient plus", async () => {
        const form = new FormController<{ a: string }>({ name: "f76" });
        let call = 0;
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                call += 1;
                if (call === 1) {
                    ctx.push(ctx.state.loading());
                    await wait(10);
                    ctx.push(ctx.state.idle());
                    await wait(10_000);
                    return ctx.state;
                }
                ctx.push(ctx.state.loading());
                await wait(20);
                throw new Error("HS");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await wait(30);
        field.change("y");
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });

        // La première passe est encore ouverte, mais elle a rendu son attente :
        // la garder « titulaire » faisait republier `loading` à la seconde en
        // échouant, et le champ restait occupé.
        expect(field.isBusy).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });
});

describe("l'écrivain se déclare, il ne se devine pas", () => {
    it("une passe sœur ouverte après celle qui écrit n'est pas titulaire", async () => {
        const form = new FormController<{ a: string }>({ name: "f77" });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                await wait(20);
                // Le `push` tombe **après** l'ouverture de la passe du `blur` :
                // « la dernière passe ouverte » désigne alors le voisin.
                ctx.push(ctx.state.loading());
                await wait(20);
                throw new Error("HS");
            },
            onBlur: async () => { await wait(120); },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        field.blur();
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
        expect(field.isBusy).toBe(false);

        await wait(150);
        // Le titulaire mal désigné faisait republier `loading` par `release`, et
        // rien ne l'éteignait plus : champ occupé à vie.
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.isBusy).toBe(false);
        expect(await form.submit()).toBe(true);
    });

    it("le vrai travailleur reste titulaire, et la soumission l'attend", async () => {
        const form = new FormController<{ a: string }>({ name: "f78" });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                await wait(10);
                ctx.push(ctx.state.loading());
                await wait(60);
                ctx.setValue("NORMALISÉ");
                return ctx.state.idle();
            },
            onFocus: async () => { await wait(20); throw new Error("télémétrie HS"); },
            onBlur: async () => { await wait(15); },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("saisie");
        field.focus();
        field.blur();
        await wait(30);

        // Le rejet du voisin ne doit pas déclarer terminé le travail en cours,
        // sinon la soumission part avec la valeur d'avant normalisation.
        expect(field.isBusy).toBe(true);
        expect(await form.submit()).toBe(true);
        expect(form.getSnapshot().values).toEqual({ a: "NORMALISÉ" });
    });

    it("un abandon rend toute la passe, pas seulement son attente", async () => {
        const form = new FormController<{ a: string }>({ name: "f79", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onMount: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton").hide());
                await wait(5);
                ctx.push(ctx.state.loading());
                await wait(10_000);
            },
        };
        const field = form.field("a", {
            required: true,
            initialValue: "gardée",
            behaviors: [behavior],
        });
        field.mount();
        form.mount();
        await until(() => field.snapshot.hasFlag("loading"));
        expect(field.snapshot.hasFlag("skeleton", "invisible")).toBe(true);

        expect(await form.submit()).toBe(false);
        // Distinguer « ce que l'attente a posé » de « ce que la passe a posé
        // avant d'attendre » n'est pas observable par le moteur : deux passes au
        // flux identique — `verified`+`locked` d'un côté, `skeleton`+`invisible`
        // de l'autre — exigeraient des issues opposées. La règle est donc unique :
        // on rend la passe. Un fait posé par une **autre** passe survit, puisqu'il
        // est dans le `before` de celle-ci (cas couvert par f28).
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.snapshot.hasAny("skeleton", "invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ a: "gardée" });
    });
});

describe("rejet et abandon rendent la même chose", () => {
    it("un rejet défait toute la passe, y compris ce qu'elle avait posé avant d'attendre", async () => {
        const form = new FormController<{ a: string }>({ name: "f80" });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.mark("tentative"));
                await wait(10);
                ctx.push(ctx.state.loading());
                await wait(10);
                throw new Error("HS");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("tentative"));
        // Un délai franc, et non l'extinction de `loading` : celle du validator
        // retombe avant que le behavior n'allume la sienne.
        await wait(60);

        // La passe a échoué : ce qu'elle avait posé n'a plus lieu d'être.
        expect(field.snapshot.hasFlag("tentative")).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
    });

    it("un abandon ne rend que ce que la passe abandonnée avait posé", async () => {
        // Cette forme était écrite « pousse l'attente puis retombe sans avis » :
        // l'attente restait alors allumée, orpheline, et il fallait la réadopter
        // pour pouvoir la rendre. Une passe qui retombe sans rien dire de
        // l'activité a désormais fini — plus d'orpheline, donc plus de
        // réadoption. Ce qui se vérifie ici reste le fond : la restitution est
        // **nominative**.
        const form = new FormController<{ a: string }>({ name: "f81", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("premium"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton"));
                await wait(5);
                ctx.push(ctx.state.loading());
                await wait(10_000);
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));
        expect(field.snapshot.hasFlag("skeleton", "premium")).toBe(true);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        // Ce que **cette** passe a posé part ; ce qu'une autre avait posé reste.
        expect(field.snapshot.hasFlag("skeleton")).toBe(false);
        expect(field.snapshot.hasFlag("premium")).toBe(true);
    });

    it("une passe qui retombe sans rien dire de l'activité rend l'attente", async () => {
        // Le pendant du cas précédent, et la règle qui l'a remplacé : l'attente
        // d'une passe dure jusqu'à sa dernière parole. Un `await` qui finit sans
        // redéclarer `loading` a fini — sans quoi une réponse périmée gardait le
        // champ occupé jusqu'à la soumission suivante, voire à vie.
        const form = new FormController<{ a: string }>({ name: "f95", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().mark("skeleton"));
                await wait(10);
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));

        await until(() => !field.snapshot.hasFlag("loading"));
        expect(field.isBusy).toBe(false);
        // Elle n'a rien retiré : ce qu'elle a poussé reste publié. Seul
        // l'abandon rend, et cette passe n'a pas été abandonnée.
        expect(field.snapshot.hasFlag("skeleton")).toBe(true);
    });

    it("une passe asynchrone garde l'attente si elle la redéclare en sortie", async () => {
        // L'échappatoire, explicite : le hook a passé la main à un envoi
        // externe, il le dit en rendant `loading`. C'est aussi ce que fait un
        // hook synchrone qui pousse l'attente et rend la main.
        const form = new FormController<{ a: string }>({ name: "f96", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                await wait(10);
                return ctx.state.loading().lock();
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(20);

        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));
        await wait(40);
        expect(field.snapshot.hasFlag("loading", "locked")).toBe(true);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasAny("loading", "locked")).toBe(false);
    });
});

describe("plus rien ne devine qui tient l'attente", () => {
    it("un hook synchrone titulaire n'est pas fermé parce que le champ chargeait déjà", async () => {
        const form = new FormController<{ a: string }>({ name: "f82", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            // Abonnement externe : le champ est déjà `loading` à l'entrée du
            // hook suivant, donc la transition d'activité ne dit rien.
            onMount: (ctx) => { ctx.push(ctx.state.loading()); },
            onFocus: (ctx) => {
                ctx.push(ctx.state.idle());
                ctx.push(ctx.state.hide().loading());
            },
        };
        const field = form.field("a", {
            required: true,
            initialValue: "gardée",
            behaviors: [behavior],
        });
        field.mount();
        form.mount();
        await wait(10);

        field.focus();
        expect(field.snapshot.hasFlag("invisible")).toBe(true);

        expect(await form.submit()).toBe(false);
        // Fermer la passe titulaire laissait l'attente orpheline : `recover()`
        // rendait contre l'état courant, donc ne rendait rien, et le formulaire
        // partait sans sa valeur obligatoire.
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(await form.submit()).toBe(true);
        expect(form.getSnapshot().values).toEqual({ a: "gardée" });
    });

    it("une sœur qui ne tient rien n'empêche pas la restitution", async () => {
        // La forme abandonnait l'attente en retombant sans avis, pour la faire
        // réadopter ; la réadoption n'existe plus. Ce qui se vérifie reste
        // entier : une sœur ouverte, qui ne demande pas l'attente, ne doit pas
        // servir de référence à la restitution d'une autre — son état d'entrée
        // portait déjà le masquage, et `recover()` ne rendait donc rien.
        const form = new FormController<{ a: string }>({ name: "f83", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().hide());
                await wait(10_000);
            },
            // Une sœur ouverte, qui ne tient rien.
            onBlur: async () => { await wait(10_000); },
        };
        const field = form.field("a", {
            required: true,
            initialValue: "gardée",
            behaviors: [behavior],
        });
        field.mount();
        form.mount();
        await wait(10);

        field.change("gardée2");
        field.blur();
        await until(() => field.snapshot.hasFlag("invisible"));
        await wait(30);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasFlag("invisible")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ a: "gardée2" });
    });

    it("un préfixe synchrone à masquer est rendu, comme le reste de la passe", async () => {
        const form = new FormController<{ a: string }>({ name: "f84", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton").hide());
                await wait(5);
                ctx.push(ctx.state.loading());
                await wait(10_000);
            },
        };
        const field = form.field("a", { required: true, behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("valeur");
        await until(() => field.snapshot.hasFlag("loading"));
        expect(await form.submit()).toBe(false);

        expect(field.snapshot.hasAny("skeleton", "invisible", "loading")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ a: "valeur" });
        expect(await form.submit()).toBe(true);
    });
});

describe("recover rend toutes les passes qu'il abandonne", () => {
    it("deux hooks en vol, l'un masque, l'autre attend", async () => {
        const form = new FormController<{ a: string }>({ name: "f85", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            // Elle masque sans allumer l'attente, et ne répond jamais.
            onChange: async (ctx) => {
                ctx.push(ctx.state.hide());
                await wait(10_000);
            },
            // Elle allume l'attente.
            onBlur: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10_000);
            },
        };
        const field = form.field("a", { required: true, behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("valeur-obligatoire");
        field.blur();
        await until(() => field.snapshot.hasFlag("invisible", "loading"));

        expect(await form.submit()).toBe(false);
        // `recover()` les abandonne toutes les deux : n'en rendre qu'une
        // laissait le champ masqué à vie, donc hors payload, et le formulaire
        // se déclarait valide en partant vide.
        expect(field.snapshot.hasAny("invisible", "loading")).toBe(false);
        expect(await form.submit()).toBe(true);
        expect(form.getSnapshot().values).toEqual({ a: "valeur-obligatoire" });
    });

    it("une ligne de liste ne part pas vide pour la même raison", async () => {
        type Fields = { rows: FieldArray<{ label: string }> };
        const form = new FormController<Fields>({ name: "f86", settleTimeout: 40 });
        const rows = form.array("rows");
        form.mount();
        const id = rows.append();
        const row = rows.row(id);
        const field = row?.form.field("label", { required: true });
        field?.mount();
        field?.change("écrit");
        await wait(20);

        expect(form.getSnapshot().values).toEqual({ rows: [{ label: "écrit" }] });
    });
});

describe("un écho synchrone n'est pas un travailleur", () => {
    it("un badge posé pendant un appel ne garde pas le champ occupé", async () => {
        const form = new FormController<{ a: string }>({ name: "f87" });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(20);
                throw new Error("HTTP 500");
            },
            // Synchrone : `ctx.state` porte déjà `loading`, donc la tranche
            // écrite le porte aussi — sans que ce hook travaille pour autant.
            onBlur: (ctx) => { ctx.push(ctx.state.mark("badge")); },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("x");
        field.blur();
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
        await wait(30);

        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.isBusy).toBe(false);
        expect(await form.submit()).toBe(true);
    });

    it("une passe discrète, qui n'affiche rien, ne garde pas le champ occupé", async () => {
        const form = new FormController<{ a: string }>({ name: "f88" });
        const behavior: IBehavior<string> = {
            // Elle attend longtemps sans jamais allumer l'attente.
            onMount: async (ctx) => {
                await wait(200);
                ctx.setOptions([{ value: "x", label: "x" }]);
            },
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading());
                await wait(10);
                throw new Error("HS");
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("x");
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
        expect(field.isBusy).toBe(false);
    });

    it("une sœur qui publie et travaille garde le champ occupé", async () => {
        const form = new FormController<{ a: string }>({ name: "f89" });
        let call = 0;
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                call += 1;
                ctx.push(ctx.state.loading());
                if (call === 1) {
                    await wait(20);
                    throw new Error("première HS");
                }
                await wait(120);
                return ctx.state.idle();
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("x");
        await wait(5);
        field.change("y");
        await wait(60);

        expect(field.isBusy).toBe(true);
        await until(() => !field.snapshot.hasFlag("loading"), { timeout: 1000 });
    });
});

describe("l'écrivain doit être reconnu avant d'être fermé", () => {
    it("une passe qui retombe en rendant une attente garde sa référence", async () => {
        const form = new FormController<{ a: string }>({ name: "f90", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton").hide());
                await wait(5);
                // Elle **retourne** une attente : son travail est fini, mais le
                // champ reste en vol pour quelqu'un d'autre.
                return ctx.state.loading();
            },
        };
        const field = form.field("a", { required: true, behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("valeur");
        await until(() => field.snapshot.hasFlag("loading"));
        expect(field.snapshot.hasFlag("skeleton", "invisible")).toBe(true);

        expect(await form.submit()).toBe(false);
        // Fermer la passe avant de l'annoncer à `setSlice` la rendait
        // méconnaissable : l'attente se voyait fabriquer une référence de
        // secours portant déjà tout ce que la passe venait de poser.
        expect(field.snapshot.hasAny("skeleton", "invisible", "loading")).toBe(false);
        expect(form.getSnapshot().values).toEqual({ a: "valeur" });
        expect(await form.submit()).toBe(true);
    });
});

describe("une attente détachée est du travail en vol", () => {
    it("un envoi lancé par un hook synchrone n'est pas éteint par le rejet d'une sœur", async () => {
        const form = new FormController<{ a: string }>({ name: "f91" });
        const behavior: IBehavior<string> = {
            // Synchrone : il démarre un envoi externe et affiche l'attente.
            // Rien ne retombera pour lui — c'est le rappel qui posera la valeur.
            onChange: (ctx) => {
                setTimeout(() => {
                    ctx.setValue("valeur-du-serveur");
                    ctx.push(ctx.state.idle().unlock());
                }, 60);
                return ctx.state.loading().lock();
            },
            onBlur: async () => { await wait(10); throw new Error("télémétrie HS"); },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("saisie");
        field.blur();
        await wait(30);

        // Le rejet de la sœur concluait « plus personne ne travaille » et
        // éteignait une attente que personne n'avait rendue : la soumission
        // partait avec la valeur d'avant.
        expect(field.isBusy).toBe(true);
        expect(await form.submit()).toBe(true);
        expect(form.getSnapshot().values).toEqual({ a: "valeur-du-serveur" });
    });

    it("et recover() peut encore la rattraper si elle ne répond jamais", async () => {
        const form = new FormController<{ a: string }>({ name: "f92", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: (ctx) => {
                void wait(10_000);
                return ctx.state.loading().lock();
            },
            onBlur: async () => { await wait(10); throw new Error("télémétrie HS"); },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("saisie");
        field.blur();
        await wait(30);

        expect(await form.submit()).toBe(false);
        // Une attente éteinte à tort sortait `recover()` du jeu — il ne visite
        // que les tranches encore `loading` — et le verrou restait à vie.
        expect(field.snapshot.hasAny("loading", "locked")).toBe(false);
    });
});

describe("les créateurs d'attente détachée s'accordent", () => {
    it("une attente encore en vol compte comme du travail", async () => {
        // Elle s'appelait « une attente réadoptée » : la passe retombait sans
        // avis et laissait l'attente orpheline. Elle pend maintenant pour de
        // bon — c'est le même cas de figure côté sœur, qui est ce que le test
        // garde : le rejet de l'une n'éteint pas l'attente de l'autre.
        const form = new FormController<{ a: string }>({ name: "f93", settleTimeout: 60 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().lock());
                await wait(10_000);
            },
            onBlur: async () => { await wait(30); throw new Error("télémétrie HS"); },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("saisie");
        field.blur();
        await wait(50);

        // Le rejet de la sœur ne doit pas éteindre une attente que personne
        // n'a rendue.
        expect(field.snapshot.hasFlag("loading", "locked")).toBe(true);
        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasAny("loading", "locked")).toBe(false);
    });

    it("une passe périmée lâche son attente sans rien rendre", async () => {
        // Elle a deux devoirs opposés, et un seul est le bon. Lâcher l'attente :
        // sinon une réponse périmée occupe le champ à vie. Mais ne **rien
        // rendre** : ce qu'elle avait posé a déjà été effacé par ce qui l'a
        // supplantée, et son `added` désigne maintenant les flags d'autrui —
        // ici celui que le remontage vient de reposer.
        const form = new FormController<{ a: string }>({ name: "f99" });
        const behavior: IBehavior<string> = {
            onMount: (ctx) => ctx.state.mark("badge"),
            onBlur: (ctx) => ctx.state.unmark("badge"),
            onChange: async (ctx) => {
                ctx.push(ctx.state.mark("badge").loading());
                await wait(30);
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.blur();
        expect(field.snapshot.hasFlag("badge")).toBe(false);
        field.change("x");
        expect(field.snapshot.hasFlag("badge")).toBe(true);

        // `reset()` supplante : il efface les tranches et rejoue le montage,
        // qui repose `badge`.
        await wait(5);
        field.reset();
        await wait(5);
        expect(field.snapshot.hasFlag("badge")).toBe(true);

        await wait(40);
        expect(field.snapshot.hasFlag("badge")).toBe(true);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        expect(field.isBusy).toBe(false);
    });

    it("un abonnement externe éteint l'attente qu'il a allumée", async () => {
        // Le rappel qui allume l'attente n'a plus de passe ouverte — la sienne
        // est retombée. Lui en ouvrir une neuve, anonyme, lui donnait une
        // référence mais lui retirait la parole : le même rappel disant `idle`
        // n'était plus reconnu, et le champ restait occupé jusqu'à la
        // soumission. C'est **sa** passe qui rouvre.
        const form = new FormController<{ a: string }>({ name: "f97" });
        const external: { start?: () => void; done?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.start = () => ctx.push(ctx.state.loading().lock());
                external.done = () => ctx.push(ctx.state.idle().unlock());
                return ctx.state;
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        external.start?.();
        expect(field.snapshot.hasFlag("loading", "locked")).toBe(true);

        external.done?.();
        expect(field.snapshot.hasAny("loading", "locked")).toBe(false);
        expect(field.isBusy).toBe(false);
        // Et le formulaire part sans avoir à attendre une convergence.
        expect(await form.submit()).toBe(true);
    });

    it("un écho de `loading` ne fait pas rouvrir une passe retombée", async () => {
        // Le rappel externe ne pousse qu'un marqueur : `ctx.state` étant la
        // tranche fusionnée, son écriture porte `loading` sans l'avoir demandé.
        // Rouvrir là-dessus, c'était remettre une passe close à la merci du
        // prochain `recover()` — et lui faire rendre un fait qui n'est pas à
        // elle. Seule une intention déclarée fait rouvrir.
        const form = new FormController<{ a: string }>({ name: "f101", settleTimeout: 40 });
        const external: { badge?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.badge = () => ctx.push(ctx.state.mark("badge"));
                return ctx.state;
            },
            // Une sœur qui pend : c'est elle qui fera passer `recover()`.
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().lock());
                await wait(10_000);
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("x");
        external.badge?.();
        expect(field.snapshot.hasFlag("loading", "locked", "badge")).toBe(true);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasAny("loading", "locked")).toBe(false);
        // Personne ne l'a demandée, personne ne la rend.
        expect(field.snapshot.hasFlag("badge")).toBe(true);
    });

    it("une passe encore en vol ne se ferme pas en rendant l'attente", async () => {
        // Elle rend l'attente entre deux phases, puis la reprend. Se fermer
        // là-dessus lui aurait fait perdre le compte de ses ajouts en rouvrant,
        // et l'abandon aurait laissé `skeleton` sur le champ — c'est-à-dire le
        // symptôme même que ce chantier ferme. Seule une passe **détachée** se
        // ferme en rendant l'attente : rien ne retombera plus pour elle.
        const form = new FormController<{ a: string }>({ name: "f102", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton").loading());
                await wait(10);
                ctx.push(ctx.state.idle());
                await wait(10);
                ctx.push(ctx.state.loading());
                await wait(10_000);
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("x");
        await until(() => field.snapshot.hasFlag("skeleton"));
        await wait(40);
        expect(field.snapshot.hasFlag("loading")).toBe(true);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasAny("loading", "skeleton")).toBe(false);
    });

    it("ce qu'un rappel externe laisse après avoir rendu l'attente est acquis", async () => {
        // L'abonnement a fini de parler : sa passe se referme. La laisser
        // ouverte, c'était la garder à la merci du prochain `recover()` — celui
        // d'une **sœur** qui pend encore — et rendre des faits déjà acquis.
        const form = new FormController<{ a: string }>({ name: "f100", settleTimeout: 40 });
        const external: { start?: () => void; done?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.start = () => ctx.push(ctx.state.loading().mark("badge"));
                external.done = () => ctx.push(ctx.state.idle().mark("badge"));
                return ctx.state;
            },
            // Une sœur qui pend : c'est elle qui fera passer `recover()`.
            onChange: async (ctx) => {
                ctx.push(ctx.state.loading().lock());
                await wait(10_000);
            },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        external.start?.();
        field.change("x");
        external.done?.();
        expect(field.snapshot.hasFlag("badge", "loading", "locked")).toBe(true);

        expect(await form.submit()).toBe(false);
        // La sœur est rendue ; ce que l'abonnement avait conclu reste.
        expect(field.snapshot.hasAny("loading", "locked")).toBe(false);
        expect(field.snapshot.hasFlag("badge")).toBe(true);
    });

    it("ce qu'une passe repose après un retrait n'est plus imputable à la première", async () => {
        // `skeleton` a deux auteurs successifs : la passe qui pend l'avait posé,
        // une autre l'a retiré, une troisième l'a reposé. L'imputation doit
        // suivre — sinon l'abandon de la première emporte le fait d'une autre,
        // et c'est exactement le symptôme que le chantier ferme.
        const form = new FormController<{ a: string }>({ name: "f98", settleTimeout: 40 });
        const behavior: IBehavior<string> = {
            onChange: async (ctx) => {
                ctx.push(ctx.state.mark("skeleton").loading());
                await wait(10_000);
            },
            onBlur: (ctx) => ctx.state.unmark("skeleton"),
            onFocus: (ctx) => ctx.state.mark("skeleton"),
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        field.change("x");
        await until(() => field.snapshot.hasFlag("loading"));
        field.blur();
        expect(field.snapshot.hasFlag("skeleton")).toBe(false);
        field.focus();
        expect(field.snapshot.hasFlag("skeleton")).toBe(true);

        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasFlag("loading")).toBe(false);
        // Reposé par une passe qui a conclu : c'est un fait acquis.
        expect(field.snapshot.hasFlag("skeleton")).toBe(true);
    });

    it("une attente ouverte par un abonnement externe compte comme du travail", async () => {
        const form = new FormController<{ a: string }>({ name: "f94", settleTimeout: 60 });
        const external: { start?: () => void } = {};
        const behavior: IBehavior<string> = {
            onMount: (ctx) => {
                external.start = () => ctx.push(ctx.state.loading().lock());
                return ctx.state;
            },
            onBlur: async () => { await wait(20); throw new Error("télémétrie HS"); },
        };
        const field = form.field("a", { behaviors: [behavior] });
        field.mount();
        form.mount();
        await wait(10);

        external.start?.();
        field.blur();
        await wait(40);

        expect(field.snapshot.hasFlag("loading", "locked")).toBe(true);
        expect(await form.submit()).toBe(false);
        expect(field.snapshot.hasAny("loading", "locked")).toBe(false);
    });
});
