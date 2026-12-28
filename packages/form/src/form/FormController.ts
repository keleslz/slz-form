/* eslint-disable @typescript-eslint/no-explicit-any */
import {
    FieldController,
    type FieldHost,
    type FieldParams,
    type FieldsShape,
    type AnyFieldView,
    type MetaOf,
    type ValueOf,
} from "../field";
import type { FieldChanges } from "../behavior/IBehavior";
import type { EngineError } from "../error/EngineError";
import { FieldArrayController } from "../array/FieldArrayController";
import type { ArrayNameOf, PlainNameOf, RowOf } from "../array/FieldArray";
import { Lifecycle } from "../lifecycle";
import { DependencyGraph } from "./DependencyGraph";
import { FormSnapshot, type FieldSummary } from "./FormSnapshot";
import type { FormStatus, FormView } from "./FormView";

type Listener = () => void;
type AnyField = FieldController<any, any>;

/**
 * Les noms de champs simples déclarés par la map — les listes en sont exclues,
 * elles passent par `form.array(...)`.
 */
export type FieldNameOf<TFields extends FieldsShape> = PlainNameOf<TFields>;

export interface FormParams {
    name: string;
    /**
     * Temps maximum accordé à **chaque étape** de la soumission : la première
     * validation, l'attente du travail asynchrone en cours (tous ses tours
     * ensemble), et chaque rejugement d'une valeur écrite pendant cette
     * attente. Les lignes d'une
     * liste ont les leurs. Une étape qui le dépasse fait échouer la soumission
     * au lieu de la laisser partir avec des valeurs incomplètes ; la durée
     * totale peut donc atteindre plusieurs fois ce délai. Défaut : 10 s.
     */
    settleTimeout?: number;
}

/**
 * Orchestrates the Fields of one form: it is where a field **joins** a form.
 *
 * The consumer never builds a FieldController by hand — it calls `field(name)`,
 * which creates it on first call and returns the same instance afterwards. That
 * is what makes adding a field a one-line change in the view, with nothing to
 * declare up front.
 *
 * It stays a coordinator, not a God Object (invariant 24): the cross-field
 * graph lives in `DependencyGraph`, the per-field state in each
 * `FieldController`, and the aggregate in `FormSnapshot`.
 */
export class FormController<TFields extends FieldsShape = FieldsShape> implements FieldHost {
    readonly name: string;

    private readonly lifecycle = new Lifecycle();
    private readonly fields = new Map<string, AnyField>();
    private readonly arrays = new Map<string, FieldArrayController<FieldsShape>>();
    private readonly graph = new DependencyGraph();
    private readonly listeners = new Set<Listener>();
    /**
     * Jeton de soumission : `reset()` le fait avancer. Une soumission partie
     * avant la remise à zéro peut retomber après elle ; elle ne doit plus rien
     * écrire — ni statut, ni verrous, ni `recover()` —, la remise à zéro a déjà
     * tout rendu.
     */
    private submitRun = 0;
    /**
     * Le tampon des erreurs du moteur. **Hors du snapshot** (invariant 10) : le
     * consommateur les lit par `engineErrors`, jamais par la surface de rendu.
     * Un tampon, pas un canal d'abonnement : une erreur du moteur est un crash
     * déjà rattrapé — un enregistrement de diagnostic, pas un événement à traiter
     * en temps réel.
     */
    private readonly engineErrors_: EngineError[] = [];
    private readonly readOnlyView: FormView;

    private readonly settleTimeout: number;
    private status: FormStatus = "idle";
    private current: FormSnapshot;
    /**
     * File de propagation. Une écriture faite pendant une propagation y est
     * empilée au lieu d'être perdue : c'est ce qui fait qu'une chaîne
     * **synchrone** a → b → c va jusqu'au bout.
     */
    private readonly queue: { name: string; changes: FieldChanges; depth: number }[] = [];
    private draining = false;
    /** Profondeur du maillon en cours de traitement, pour borner les chaînes. */
    private depth = 0;

    constructor(params: FormParams) {
        this.name = params.name;
        this.settleTimeout = params.settleTimeout ?? 10_000;
        this.current = this.buildSnapshot();

        // eslint-disable-next-line @typescript-eslint/no-this-alias -- object-literal getters need the instance captured
        const form = this;
        this.readOnlyView = {
            name: this.name,
            get status(): FormStatus {
                return form.status;
            },
            // Un champ, ou une liste : les deux se déclarent dans `watch`, les
            // deux doivent donc se lire.
            field: (name) => form.fields.get(name)?.view() ?? form.arrayView(name),
            values: () => form.values(),
        };
    }

    // ── field registration ───────────────────────────────────────────────
    /**
     * Returns the field named `name`, creating it on first call.
     *
     * `params` are read at creation only: identity (behaviors, validator) is
     * fixed for the field's lifetime, so passing inline objects from a React
     * render is safe. Later changes go through `FieldController.update`.
     */
    field<K extends FieldNameOf<TFields>>(
        name: K,
        params?: Omit<FieldParams<ValueOf<TFields[K]>, MetaOf<TFields[K]>>, "name">,
    ): FieldController<ValueOf<TFields[K]>, MetaOf<TFields[K]>> {
        type Controller = FieldController<ValueOf<TFields[K]>, MetaOf<TFields[K]>>;

        const existing = this.fields.get(name);
        if (existing) {
            return existing as Controller;
        }

        const controller: Controller = new FieldController({ ...params, name });
        controller.attach(this);
        this.fields.set(name, controller);

        try {
            this.graph.register(name, controller.dependencies());
        } catch (error) {
            this.fields.delete(name);
            throw error;
        }

        this.commit();
        return controller;
    }

    /**
     * La liste nommée `name`, créée au premier appel — symétrique de `field()`.
     *
     * Chaque ligne est un `FormController` à part entière : sa validation, son
     * graphe de dépendances et ses instantanés sont ceux qu'on connaît déjà.
     */
    array<K extends ArrayNameOf<TFields>>(name: K): FieldArrayController<RowOf<TFields[K]>> {
        type Rows = FieldArrayController<RowOf<TFields[K]>>;

        const existing = this.arrays.get(name);
        if (existing) {
            return existing as unknown as Rows;
        }

        const controller = new FieldArrayController<RowOf<TFields[K]>>({
            name,
            createRow: (id) => new FormController<RowOf<TFields[K]>>({
                name: id,
                settleTimeout: this.settleTimeout,
            }),
            // La liste dit ce qui a réellement bougé, axe par axe. Un
            // observateur n'est réveillé que par les axes qu'il a déclarés :
            // un `touched` ou un montage dans une ligne ne relance donc pas
            // ceux qui observent la valeur (arbitrage 18).
            onChanged: (changes) => this.notifyFieldChanged(name, changes),
        });

        this.arrays.set(name, controller as unknown as FieldArrayController<FieldsShape>);
        if (this.lifecycle.isMounted) {
            controller.mount();
        }
        this.commit();
        return controller;
    }

    has(name: FieldNameOf<TFields>): boolean {
        return this.fields.has(name);
    }

    /**
     * Le contrôleur d'un champ existant, typé depuis la map.
     *
     * Rendre `FieldController<any, any>` faisait de cette méthode un trou dans
     * le typage : `form.get("a")?.change(12345)` compilait sur une map qui
     * déclare `a: string`.
     */
    get<K extends FieldNameOf<TFields>>(
        name: K,
    ): FieldController<ValueOf<TFields[K]>, MetaOf<TFields[K]>> | null {
        return (this.fields.get(name) ?? null) as
            FieldController<ValueOf<TFields[K]>, MetaOf<TFields[K]>> | null;
    }

    /** Retire une liste et démonte ses lignes. */
    removeArray(name: ArrayNameOf<TFields>): void {
        const rows = this.arrays.get(name);
        if (!rows) {
            return;
        }
        rows.unmount();
        this.arrays.delete(name);
        this.graph.unregister(name);
        this.commit();
    }

    remove(name: FieldNameOf<TFields>): void {
        const field = this.fields.get(name);
        if (!field) {
            return;
        }
        field.unmount();
        // Un champ retiré pendant une soumission n'est plus dans la map : ni le
        // `finally` de `submit()`, ni `reset()` ne le retrouveraient, et il
        // resterait `submitting` + `locked` (#19).
        field.setSubmitting(false);
        this.fields.delete(name);
        this.graph.unregister(name);
        this.commit();
    }

    names(): readonly FieldNameOf<TFields>[] {
        return [...this.fields.keys()] as FieldNameOf<TFields>[];
    }

    // ── FieldHost ────────────────────────────────────────────────────────
    formView(): FormView {
        return this.readOnlyView;
    }

    notifyFieldChanged(name: string, changes: FieldChanges): void {
        this.commit();

        if (!changes.value && !changes.validity && !changes.activity) {
            return;
        }

        this.queue.push({ name, changes, depth: this.depth + 1 });

        // Déjà dans la boucle : l'écriture qui vient d'être faite sera traitée
        // par le tour suivant. Sans cette file, la garde de réentrance avalait
        // silencieusement le deuxième maillon d'une chaîne synchrone.
        if (this.draining) {
            return;
        }

        this.draining = true;
        try {
            while (this.queue.length > 0) {
                const next = this.queue.shift();
                if (!next) {
                    continue;
                }
                // La borne porte sur la **profondeur de chaîne**, jamais sur le
                // volume : cent champs observant un même pays, c'est cent
                // dispatches pour une seule étape, et c'est parfaitement normal.
                if (next.depth > FormController.MAX_PROPAGATION_DEPTH) {
                    throw new Error(
                        `[slz] Propagation ne converge pas dans "${this.name}" `
                        + `après ${FormController.MAX_PROPAGATION_DEPTH} maillons : un behavior écrit-il en boucle ?`,
                    );
                }
                this.depth = next.depth;
                this.dispatch(next.name, next.changes);
            }
        } finally {
            this.draining = false;
            this.depth = 0;
            this.queue.length = 0;
        }
    }

    /**
     * Reçoit une erreur du moteur remontée par un champ et la bufferise
     * (invariant 38). Le moteur ne loggue jamais ; le consommateur lit le tampon
     * par `engineErrors` quand il a une raison de le consulter — après un
     * `submit()` refusé, dans un panneau de diagnostic, dans un test.
     *
     * Le tampon est borné aux plus récentes : une erreur d'`onUnmount` arrivée
     * après le cleanup y reste lisible, rien n'est perdu.
     */
    reportEngineError(error: EngineError): void {
        this.engineErrors_.push(error);
        if (this.engineErrors_.length > FormController.ENGINE_ERROR_CAP) {
            this.engineErrors_.splice(0, this.engineErrors_.length - FormController.ENGINE_ERROR_CAP);
        }
    }

    private dispatch(name: string, changes: FieldChanges): void {
        const observers = this.graph.observersOf(name);
        if (observers.length === 0) {
            return;
        }

        // La source est un champ, ou une liste : les deux s'observent.
        const view = this.fields.get(name)?.view() ?? this.arrayView(name);
        if (!view) {
            return;
        }

        for (const observer of observers) {
            this.fields.get(observer)?.notifyDependency(view, changes);
        }
    }

    /**
     * Projection d'une liste sous la forme que voit un observateur.
     *
     * Sa valeur est le tableau de ses lignes, et son verdict celui de
     * l'ensemble — ce qu'il faut pour qu'une règle « la somme fait 100 »
     * déclare simplement `watch: ["lines"]`.
     */
    /** Lue aussi par la surface de lecture du formulaire, d'où l'absence de `private`. */
    arrayView(name: string): AnyFieldView | null {
        const rows = this.arrays.get(name);
        if (!rows) {
            return null;
        }
        const ui = rows.ui;
        const errors = rows.errors;
        return {
            name,
            value: rows.values(),
            ui,
            errors,
            issues: [],
            // Une liste n'agrège pas encore les failures de ses lignes (arbitrage 44).
            failures: [],
            options: [],
            hasFlag: (...flags) => ui.hasFlag(...flags),
            hasAny: (...flags) => ui.hasAny(...flags),
        };
    }

    // ── lifecycle ────────────────────────────────────────────────────────
    mount(): void {
        this.lifecycle.mount();
        // Symétrique de `unmount`, qui descend jusqu'aux champs : sans ça un
        // cycle démontage/remontage vidait le payload en silence.
        for (const field of this.fields.values()) {
            field.mount();
        }
        for (const rows of this.arrays.values()) {
            rows.mount();
        }
    }

    /** Un travail asynchrone est en cours, dans un champ ou dans une ligne. */
    get isBusy(): boolean {
        // Les champs **montés** — le même périmètre que le flag `loading` du
        // formulaire. Un champ jamais monté, ou démonté, ne fait pas partie du
        // formulaire qu'on remplit, et plus personne n'attend son travail.
        return [...this.fields.values()].some((field) => field.isMounted && field.isBusy)
            || [...this.arrays.values()].some((rows) => rows.isBusy);
    }

    update(mutate: () => void): boolean {
        return this.lifecycle.update(mutate);
    }

    unmount(): void {
        if (this.lifecycle.isUnmounted) {
            return;
        }
        for (const rows of this.arrays.values()) {
            rows.unmount();
        }
        if (!this.lifecycle.unmount()) {
            return;
        }
        for (const field of this.fields.values()) {
            field.unmount();
        }
    }

    get isMounted(): boolean {
        return this.lifecycle.isMounted;
    }

    get isUnmounted(): boolean {
        return this.lifecycle.isUnmounted;
    }

    // ── submission ───────────────────────────────────────────────────────
    /**
     * Marque tous les champs montés comme touchés, fait partir sans attendre
     * tout travail différé, **attend que plus rien ne soit en vol**, puis statue.
     *
     * L'attente est le point important : un behavior asynchrone qui écrit une
     * valeur doit avoir fini avant qu'on juge le formulaire, sinon on soumet une
     * valeur qui n'est pas encore posée.
     *
     * Renvoie `false` si le formulaire est invalide **ou** si les valeurs n'ont
     * pas convergé dans le temps imparti — dans les deux cas, rien n'est soumis.
     */
    async submit(): Promise<boolean> {
        // Deux soumissions concurrentes partaient toutes les deux.
        if (this.status === "submitting") {
            return false;
        }
        // Le jeton est pris **avant** toute notification : un abonné qui
        // appelle `reset()` dès le passage en « submitting » doit trouver la
        // soumission déjà identifiée, sinon il ne la supplante pas.
        const run = ++this.submitRun;
        this.setStatus("submitting");
        const mounted = [...this.fields.values()].filter((field) => field.isMounted);

        for (const field of mounted) {
            // Chaque verrou notifie, et un abonné peut remettre à zéro en
            // pleine boucle : les champs suivants ne doivent pas être verrouillés
            // après coup, personne ne les relâcherait plus.
            if (run !== this.submitRun) {
                break;
            }
            field.setSubmitting(true);
        }

        try {
            if (run !== this.submitRun) {
                return false;
            }
            return await this.runSubmit(mounted, run);
        } finally {
            // Sans ce `finally`, la moindre exception — y compris levée par une
            // garde du moteur — laissait le formulaire verrouillé sur
            // « submitting », sans aucun chemin de sortie : `reset()` lui-même
            // ne remettait pas `submitting` à zéro.
            // L'**union** des deux listes, et non l'une ou l'autre : un champ
            // monté pendant la soumission a pris le verrou au montage et ne
            // serait jamais relâché s'il fallait avoir été présent au départ ;
            // un champ retiré entre-temps n'est plus dans la map et resterait
            // verrouillé pour toujours.
            if (run === this.submitRun) {
                for (const field of new Set([...mounted, ...this.fields.values()])) {
                    field.setSubmitting(false);
                }
                this.leaveSubmitting();
            }
        }
    }

    /** Quitte l'état de soumission s'il n'a pas déjà été tranché. */
    private leaveSubmitting(): void {
        if (this.status === "submitting") {
            this.setStatus("idle");
        }
    }

    private async runSubmit(mounted: readonly AnyField[], run: number): Promise<boolean> {
        // `field.submit()` touche le champ, déclenche `onSubmit` — ce qui fait
        // partir les fenêtres différées — et revalide.
        //
        // Borné : un validator dont la promesse ne retombe jamais — un `fetch`
        // sans timeout — bloquerait ici, hors de toute deadline, et laisserait
        // le formulaire verrouillé à vie.
        const touched = await FormController.withDeadline(
            Promise.all(mounted.map((field) => field.submit())),
            this.settleTimeout,
        );

        // Supplantée par un `reset()` : la remise à zéro a déjà rendu champs et
        // statut. Vérifié **entre chaque étape**, et pas seulement à la fin :
        // une soumission périmée qui continuait soumettait les lignes du
        // formulaire neuf et rejugeait ses champs.
        if (run !== this.submitRun) {
            return false;
        }

        // Les lignes sont soumises avec le reste : leurs valeurs doivent être
        // posées et jugées avant qu'on statue sur le formulaire.
        const rowsValid = (await Promise.all(
            [...this.arrays.values()].map((rows) => rows.submit()),
        )).every(Boolean);
        if (run !== this.submitRun) {
            return false;
        }

        const settled = touched && await this.settle(mounted, run);
        if (run !== this.submitRun) {
            return false;
        }

        if (!settled) {
            // La convergence a expiré : un champ est resté en vol. Sans ça il
            // garderait `loading` + `locked` indéfiniment, et **toutes** les
            // soumissions suivantes échoueraient.
            for (const field of mounted) {
                field.recover();
            }
        }

        const valid = settled && rowsValid && this.buildSnapshot().hasFlag("valid");
        this.setStatus(valid ? "submitted" : "idle");
        return valid;
    }

    reset(): void {
        // Une soumission en vol est supplantée : elle ne relâchera plus les
        // verrous en retombant, c'est donc ici qu'on les rend. Sans ça, une
        // soumission restée pendue laissait les champs `locked` + `submitting`
        // après la remise à zéro (#19).
        this.submitRun += 1;
        for (const field of this.fields.values()) {
            field.setSubmitting(false);
            field.reset();
        }
        for (const rows of this.arrays.values()) {
            rows.reset();
        }
        // Le tampon d'erreurs suit le cycle de vie du remplissage : `reset()` le
        // vide, la soumission le laisse intact (une erreur survenue en
        // soumettant doit rester lisible après coup).
        this.engineErrors_.length = 0;
        this.setStatus("idle");
    }

    // ── read surface ─────────────────────────────────────────────────────
    /** Stable reference: safe to pass straight to `useSyncExternalStore`. */
    getSnapshot = (): FormSnapshot => this.current;

    get snapshot(): FormSnapshot {
        return this.current;
    }

    /** Stable reference: safe to pass straight to `useSyncExternalStore`. */
    listen = (listener: Listener): (() => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    /**
     * Les erreurs du moteur captées jusqu'ici, des plus anciennes aux plus
     * récentes (bornées à `ENGINE_ERROR_CAP`, 50). Vidées par `reset()`, pas
     * par la soumission.
     *
     * **Hors du snapshot** (invariant 10) : ce n'est pas de l'état de rendu mais
     * un enregistrement de diagnostic, à consulter quand on a une raison — après
     * un `submit()` refusé, dans un panneau de debug, dans un test. Une copie
     * défensive — le tampon interne ne fuite pas.
     */
    get engineErrors(): readonly EngineError[] {
        return [...this.engineErrors_];
    }

    /**
     * Le payload : tous les champs **montés**, masqués inclus. Un champ figure
     * dans `values` tant qu'il n'a pas été démonté ; sa visibilité n'est plus
     * qu'un fait d'affichage. Seuls les champs démontés en sortent (arbitrage
     * 35). La validité, elle, continue d'exclure les masqués.
     */
    values(): Readonly<Record<string, unknown>> {
        return this.buildSnapshot().values;
    }

    // ── internals ────────────────────────────────────────────────────────
    /**
     * Attend que plus aucun champ ne soit en vol, puis revalide : une valeur
     * écrite pendant l'attente doit être jugée, pas celle qu'elle a remplacée.
     *
     * Boucle, parce qu'une écriture peut en déclencher une autre — un lookup en
     * chaîne (code postal → ville → région). Bornée en passes et dans le temps.
     */
    private async settle(fields: readonly AnyField[], run: number): Promise<boolean> {
        const deadline = Date.now() + this.settleTimeout;
        const before = new Map<AnyField, unknown>(fields.map((field) => [field, field.snapshot.value]));

        for (let round = 0; round < FormController.MAX_SETTLE_ROUNDS; round += 1) {
            const wasBusy = fields.some((field) => field.isBusy);
            if (!(await this.waitIdle(fields, deadline))) {
                return false;
            }
            if (run !== this.submitRun) {
                return false;
            }
            // Rien n'était en vol au premier tour : `field.submit()` vient de
            // valider, et le moteur n'a rien écrit depuis — une écriture externe
            // pendant la soumission n'est pas refusée (arbitrage 39). Revalider ici
            // doublerait chaque appel réseau de validation, à chaque soumission.
            if (!wasBusy) {
                return true;
            }

            // Et même quand quelque chose était en vol, seuls les champs dont
            // la **valeur** a bougé pendant l'attente ont besoin d'être rejugés.
            // Rejouer tout le formulaire multipliait les vérifications réseau
            // par le nombre de champs.
            const changed = fields.filter((field) => !Object.is(field.snapshot.value, before.get(field)));
            for (const field of fields) {
                before.set(field, field.snapshot.value);
            }
            // Borné lui aussi, par **son propre** `settleTimeout` : une valeur
            // écrite pendant l'attente — un lookup qui retombe — est rejugée par
            // une règle qui peut ne jamais répondre. Hors délai, `submit()` ne
            // rendait plus jamais la main (#19). Pas le reste de l'attente : il
            // peut valoir 0, et refuserait un rejugement que rien ne bornait.
            const rejudged = await FormController.withDeadline(
                Promise.all(changed.map((field) => field.validateNow())),
                this.settleTimeout,
            );
            if (!rejudged) {
                return false;
            }
            if (!fields.some((field) => field.isBusy)) {
                return true;
            }
        }
        return false;
    }

    private waitIdle(fields: readonly AnyField[], deadline: number): Promise<boolean> {
        if (!fields.some((field) => field.isBusy)) {
            return Promise.resolve(true);
        }

        return new Promise<boolean>((resolve) => {
            const unsubscribes: (() => void)[] = [];

            const done = (settled: boolean) => {
                clearTimeout(timer);
                for (const unsubscribe of unsubscribes) {
                    unsubscribe();
                }
                resolve(settled);
            };

            // Un champ qui cesse d'être en vol modifie forcément son snapshot,
            // donc notifie : pas besoin de scruter.
            for (const field of fields) {
                unsubscribes.push(field.listen(() => {
                    if (!fields.some((f) => f.isBusy)) {
                        done(true);
                    }
                }));
            }

            const timer = setTimeout(() => done(false), Math.max(0, deadline - Date.now()));
        });
    }

    private setStatus(status: FormStatus): void {
        if (this.status === status) {
            return;
        }
        this.status = status;
        this.commit();
    }

    private commit(): void {
        const next = this.buildSnapshot();
        if (this.current.equals(next)) {
            return;
        }
        this.current = next;
        for (const listener of this.listeners) {
            listener();
        }
    }

    private buildSnapshot(): FormSnapshot {
        const summaries: FieldSummary[] = [];
        for (const [name, field] of this.fields) {
            const snapshot = field.snapshot;
            summaries.push({
                name,
                value: snapshot.value,
                ui: snapshot.ui,
                errors: snapshot.errors,
                failures: snapshot.failures,
            });
        }
        const arrays = [...this.arrays.entries()].map(([name, rows]) => ({
            name,
            ui: rows.ui,
            values: rows.values(),
            errors: rows.errors,
        }));
        return new FormSnapshot(this.name, this.status, summaries, arrays);
    }

    /**
     * Résout `false` si la promesse n'a pas retombé dans le temps imparti.
     *
     * La promesse continue sa vie — on ne peut pas l'annuler — mais la soumission,
     * elle, cesse d'attendre : un appel réseau sans timeout ne doit pas condamner
     * le formulaire.
     */
    private static withDeadline(work: Promise<unknown>, timeout: number): Promise<boolean> {
        return new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => resolve(false), timeout);
            void work.then(
                () => { clearTimeout(timer); resolve(true); },
                () => { clearTimeout(timer); resolve(false); },
            );
        });
    }

    /** Passes de convergence avant d'abandonner : couvre les lookups en chaîne. */
    private static readonly MAX_SETTLE_ROUNDS = 5;

    /** Filet de sécurité : le graphe interdit les cycles, ceci attrape les oscillations. */
    private static readonly MAX_PROPAGATION_DEPTH = 50;

    /**
     * Taille maximale du tampon d'erreurs du moteur. On garde les **plus récentes** :
     * un formulaire qui vit longtemps et casse en boucle ne doit pas retenir un
     * historique sans fin, et ce qui vient de se produire prime.
     */
    private static readonly ENGINE_ERROR_CAP = 50;
}
