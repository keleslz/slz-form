import type { FieldFailure } from "../error/FieldFailure";
import type { FormFlag } from "./FormFlag";
import type { UiState } from "../state";
import type { FormStatus } from "./FormView";

/** Un champ, vu du formulaire : ses flags et ses données. */
export interface FieldSummary {
    readonly name: string;
    readonly value: unknown;
    readonly ui: UiState;
    /**
     * Les constats bloquants. `errors` vide **est** le verdict « ce champ ne
     * bloque pas » — le flag `error`, lui, dit seulement ce qu'on affiche.
     */
    readonly errors: readonly string[];
    /** Ce qui a cassé autour du champ, hors verdict (invariant 40). */
    readonly failures: readonly FieldFailure[];
}

/** Une liste de lignes, vue du formulaire parent. */
export interface ArraySummary {
    readonly name: string;
    readonly ui: UiState;
    readonly values: readonly Readonly<Record<string, unknown>>[];
    /** Les constats bloquants de toutes ses lignes, à plat. */
    readonly errors: readonly string[];
}

/**
 * The form's state at an instant T — an aggregate over its fields, kept
 * deliberately thin (invariant 21).
 *
 * Comme un champ : des **flags**, lus par `hasFlag` / `hasAny`, et des
 * **données**. Aucun booléen d'état (invariant 32).
 *
 * Consuming it is opt-in: subscribing here means "I care about the whole form"
 * (a submit button, a debug panel). Fields never read it, so a change on one
 * field does not re-render the others (invariants 11, 22).
 */
export class FormSnapshot {
    readonly name: string;
    readonly status: FormStatus;
    readonly fields: readonly FieldSummary[];
    readonly arrays: readonly ArraySummary[];

    constructor(
        name: string,
        status: FormStatus,
        fields: readonly FieldSummary[],
        arrays: readonly ArraySummary[] = [],
    ) {
        this.name = name;
        this.status = status;
        this.fields = fields;
        this.arrays = arrays;
    }

    /**
     * ET — le formulaire porte **tous** ces flags.
     *
     * ```tsx
     * <button disabled={!form.hasFlag("valid", "idle")}>Envoyer</button>
     * ```
     */
    hasFlag(...flags: FormFlag[]): boolean {
        return flags.every((flag) => this.holds(flag));
    }

    /** OU — le formulaire porte **au moins un** de ces flags. */
    hasAny(...flags: FormFlag[]): boolean {
        return flags.some((flag) => this.holds(flag));
    }

    /** Projection à plat — débogage, rendu de l'état brut. */
    get flags(): readonly FormFlag[] {
        const flags: FormFlag[] = [this.validity, this.status];
        if (this.isLoading) {
            flags.push("loading");
        }
        if (this.isTouched) {
            flags.push("touched");
        }
        if (this.hasFailures) {
            flags.push("failed");
        }
        return flags;
    }

    get values(): Readonly<Record<string, unknown>> {
        const values: Record<string, unknown> = {};
        for (const field of this.inPayload) {
            values[field.name] = field.value;
        }
        for (const rows of this.arrays) {
            values[rows.name] = rows.values;
        }
        return values;
    }

    get errors(): Readonly<Record<string, readonly string[]>> {
        const errors: Record<string, readonly string[]> = {};
        for (const field of this.contributing) {
            if (field.errors.length > 0) {
                errors[field.name] = field.errors;
            }
        }
        for (const rows of this.arrays) {
            if (rows.errors.length > 0) {
                errors[rows.name] = rows.errors;
            }
        }
        return errors;
    }

    /**
     * Ce qui a cassé, champ par champ, sur les champs **montés** — masqués
     * compris : une liste qui n'a pas pu charger a échoué, visible ou non. Hors
     * verdict, et absent des listes répétables pour l'instant (arbitrage 44).
     */
    get failures(): Readonly<Record<string, readonly FieldFailure[]>> {
        const failures: Record<string, readonly FieldFailure[]> = {};
        for (const field of this.mounted) {
            if (field.failures.length > 0) {
                failures[field.name] = field.failures;
            }
        }
        return failures;
    }

    field(name: string): FieldSummary | null {
        return this.fields.find((field) => field.name === name) ?? null;
    }

    equals(other: FormSnapshot): boolean {
        return this.name === other.name
            && this.status === other.status
            && this.fields.length === other.fields.length
            && this.fields.every((field, i) => FormSnapshot.sameSummary(field, other.fields[i]))
            && this.arrays.length === other.arrays.length
            && this.arrays.every((rows, i) => FormSnapshot.sameArray(rows, other.arrays[i]));
    }

    /**
     * Le verdict, pas l'affichage.
     *
     * Comptent seuls les champs **montés et visibles** : un champ démonté ou
     * masqué ne fait pas partie du formulaire qu'on remplit. Sans ça, un champ
     * conditionnel obligatoire mais invisible rendait la soumission impossible
     * sans que l'utilisateur puisse rien y faire.
     *
     * Le critère est `errors`, pas le flag `error` du champ : un formulaire
     * prérempli et correct est valide même si personne n'a encore rien touché
     * (arbitrage 24).
     */
    private get validity(): FormValidity {
        const clean = this.contributing.every((field) => field.errors.length === 0)
            && this.arrays.every((rows) => rows.errors.length === 0);
        return clean ? "valid" : "error";
    }

    /**
     * Les champs qui pèsent sur la **validité** et les **errors** — les montés
     * visibles. Un champ masqué en sort : il ne doit pas condamner la soumission
     * (invariant 29, côté validité).
     */
    private get contributing(): readonly FieldSummary[] {
        return this.mounted.filter((field) => !field.ui.hasFlag("invisible"));
    }

    /**
     * Les champs qui entrent dans le **payload** — tous les montés, masqués
     * inclus. La visibilité n'est plus qu'un fait d'affichage pour le payload :
     * un champ figure dans `values` tant qu'il n'a pas été démonté (arbitrage
     * 35). La validité, elle, reste sur `contributing` — un champ masqué ne
     * bloque pas la soumission.
     */
    private get inPayload(): readonly FieldSummary[] {
        return this.mounted;
    }

    /** Les champs qui font partie du formulaire, visibles ou non. */
    private get mounted(): readonly FieldSummary[] {
        return this.fields.filter((field) => field.ui.hasFlag("mounted"));
    }

    /**
     * Les champs **montés**, visibles ou non — le même périmètre que
     * `FormController.isBusy`.
     *
     * « Masqué vaut absent » (invariant 29) vaut pour la validité et le
     * payload : un champ conditionnel ne doit pas condamner la soumission. Son
     * travail asynchrone, lui, est bien réel et la convergence l'attend, donc
     * filtrer sur `contributing` déclarait le formulaire au repos pendant qu'il
     * patientait jusqu'à `settleTimeout`.
     *
     * Élargir à *tous* les champs serait l'excès inverse : un champ démonté en
     * vol n'est plus attendu par personne, et le flag ne redescendrait jamais.
     *
     * Ce n'est pas exactement ce que `submit()` attend : la convergence
     * travaille sur la liste figée à son entrée, donc un champ monté **pendant**
     * la soumission peut la voir aboutir alors qu'il travaille encore. Le flag,
     * lui, dit la vérité de l'instant.
     */
    private get isLoading(): boolean {
        return this.mounted.some((field) => field.ui.hasFlag("loading"))
            || this.arrays.some((rows) => rows.ui.hasFlag("loading"));
    }

    private get hasFailures(): boolean {
        return this.mounted.some((field) => field.failures.length > 0);
    }

    private get isTouched(): boolean {
        return this.fields.some((field) => field.ui.hasFlag("touched"));
    }

    private holds(flag: FormFlag): boolean {
        switch (flag) {
            case "valid":
            case "error":
                return this.validity === flag;
            case "loading":
                return this.isLoading;
            case "touched":
                return this.isTouched;
            case "failed":
                return this.hasFailures;
            default:
                return this.status === flag;
        }
    }

    private static sameSummary(a: FieldSummary, b: FieldSummary | undefined): boolean {
        return b !== undefined
            && a.name === b.name
            && Object.is(a.value, b.value)
            && a.ui.equals(b.ui)
            && FormSnapshot.sameMessages(a.errors, b.errors)
            && a.failures.length === b.failures.length
            && a.failures.every((failure, i) => failure === b.failures[i]);
    }

    private static sameArray(a: ArraySummary, b: ArraySummary | undefined): boolean {
        return b !== undefined
            && a.name === b.name
            && a.ui.equals(b.ui)
            && FormSnapshot.sameMessages(a.errors, b.errors)
            && a.values.length === b.values.length
            && a.values.every((row, i) => FormSnapshot.sameRow(row, b.values[i]));
    }

    private static sameMessages(a: readonly string[], b: readonly string[]): boolean {
        return a.length === b.length && a.every((message, i) => message === b[i]);
    }

    private static sameRow(a: Readonly<Record<string, unknown>>, b: Readonly<Record<string, unknown>> | undefined): boolean {
        if (b === undefined) {
            return false;
        }
        const keys = Object.keys(a);
        return keys.length === Object.keys(b).length
            && keys.every((key) => Object.is(a[key], b[key]));
    }
}

type FormValidity = "valid" | "error";
