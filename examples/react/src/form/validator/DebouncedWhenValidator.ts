import { DebouncedValidator, IValidator, type ValidationContext, type ValidationReport } from "core-slz-form";

/**
 * Diffère le validateur décoré **selon le contexte** : la même règle part sans
 * délai dans un cas, par salve de frappe dans l'autre. Le n° de commande est
 * vérifié à chaque frappe en édition, une fois par salve (B51), et tout de
 * suite en création. La décision est lue à chaque exécution, donc un même
 * champ change de régime quand le contexte change.
 *
 * Cette classe disparaît le jour où `DebouncedValidator` accepte un délai
 * décidé par le contexte (voir « DebouncedValidator à délai fixe »).
 */
export class DebouncedWhenValidator<T = string> extends IValidator<T> {
    override readonly watch: readonly string[];
    override readonly validateWhenEmpty: boolean | undefined;

    private readonly immediate: IValidator<T>;
    private readonly deferred: DebouncedValidator<T>;
    private readonly when: (ctx: ValidationContext) => boolean;
    private unsubscribe: (() => void) | null = null;

    constructor(inner: IValidator<T>, params: {
        delay: number;
        /** Différer ? Lu à chaque exécution, avec le contexte du champ. */
        when: (ctx: ValidationContext) => boolean;
        /** Les champs que `when` lit, pour que la règle rejoue quand ils changent. */
        watch?: readonly string[];
    }) {
        super();
        this.immediate = inner;
        this.deferred = new DebouncedValidator(inner, params.delay);
        this.when = params.when;
        this.watch = [...(inner.watch ?? []), ...(params.watch ?? [])];
        this.validateWhenEmpty = inner.validateWhenEmpty;
        this.listen();
    }

    /** Un seul abonnement, posé au besoin : le décorateur différé relaie déjà ce que la règle déclare périmé. */
    private listen(): void {
        if (this.unsubscribe === null) {
            this.unsubscribe = this.deferred.onStale(() => this.requestRevalidation());
        }
    }

    override runInto(value: T | undefined, report: ValidationReport, ctx: ValidationContext): void | Promise<void> {
        this.listen();
        return super.runInto(value, report, ctx);
    }

    protected validate(value: T, report: ValidationReport, ctx: ValidationContext): void | Promise<void> {
        return (this.when(ctx) ? this.deferred : this.immediate).runInto(value, report, ctx);
    }

    override flush(): void {
        this.deferred.flush();
    }

    override reset(): void {
        this.deferred.reset();
        super.reset();
    }

    detach(): void {
        this.unsubscribe?.();
        this.unsubscribe = null;
        this.deferred.detach();
    }
}
