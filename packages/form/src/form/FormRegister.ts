/* eslint-disable @typescript-eslint/no-explicit-any */
import type { FormController } from "./FormController";
import type { FormSnapshot } from "./FormSnapshot";
import type { FormsShape } from "./FormsShape";

type Listener = () => void;

export interface FormRegisterParams {
    values: readonly FormController<any>[];
}

/**
 * The single place that knows every form of the consuming app.
 *
 * Same role as a root reducer: each form is declared in its own contextual
 * module, and they are gathered here once. Nothing else imports a form
 * instance — views address forms by name through this register, which is what
 * keeps `new FormController<any>(...)` from leaking into every component.
 *
 * Instantiable at module level: it holds no framework state.
 *
 * `TForms` est la map des formulaires de l'application, déclarée une fois à
 * côté du registre : elle rattache chaque nom à sa map de champs, et
 * `get`, `require` et `formOf` rendent le formulaire typé par elle.
 *
 * ```ts
 * type Forms = { address: AddressFields; order: OrderFields };
 * export const register = new FormRegister<Forms>({ values: [addressForm, orderForm] });
 * export const { formOf } = register;
 *
 * formOf("address").field("postcode", {});  // nom de champ vérifié sur AddressFields
 * ```
 *
 * Le constructeur ne peut pas déduire les noms des instances qu'il reçoit : la
 * map est déclarée par l'application, et ses noms doivent être ceux des
 * formulaires enregistrés. Un nom de la map absent du registre fait échouer
 * `require` à l'appel. Sans paramètre de type, la map par défaut accepte tout
 * nom et rend un `FormController<any>`, comme avant.
 */
export class FormRegister<TForms extends FormsShape = Record<string, any>> {
    private readonly forms = new Map<string, FormController<any>>();
    private readonly listeners = new Set<Listener>();
    private readonly unsubscribes: (() => void)[] = [];

    constructor(params: FormRegisterParams) {
        for (const form of params.values) {
            if (this.forms.has(form.name)) {
                throw new Error(`[slz] Duplicate form name "${form.name}" in the register.`);
            }
            this.forms.set(form.name, form);
            this.unsubscribes.push(form.listen(() => this.emit()));
        }
    }

    get<K extends Extract<keyof TForms, string>>(name: K): FormController<TForms[K]> | null {
        return this.forms.get(name) ?? null;
    }

    /** Same as `get`, but fails loudly — a typo in a form name is a wiring bug. */
    require<K extends Extract<keyof TForms, string>>(name: K): FormController<TForms[K]> {
        const form = this.forms.get(name);
        if (!form) {
            throw new Error(
                `[slz] Unknown form "${name}". Registered: ${this.names().join(", ") || "(none)"}.`,
            );
        }
        return form;
    }

    /**
     * Tous les formulaires, chacun typé par sa propre map : une union de
     * contrôleurs, pas un contrôleur d'une union de maps, qui rendrait
     * `field()` inutilisable sur chaque élément.
     */
    all(): readonly {
        [K in Extract<keyof TForms, string>]: FormController<TForms[K]>;
    }[Extract<keyof TForms, string>][] {
        return [...this.forms.values()];
    }

    names(): readonly string[] {
        return [...this.forms.keys()];
    }

    /** State of every form at an instant T. */
    snapshots(): readonly FormSnapshot[] {
        return this.all().map((form) => form.snapshot);
    }

    /**
     * Le formulaire d'un nom, typé par sa map : le même `require`, lié à
     * l'instance pour être déstructuré. Le module du registre l'exporte une
     * fois, `export const { formOf } = register;`, et le code de l'application
     * l'importe de là.
     */
    formOf = <K extends Extract<keyof TForms, string>>(name: K): FormController<TForms[K]> =>
        this.require(name);

    /** Opt-in, app-wide: for a devtool or a debug panel, never for a field. */
    listen = (listener: Listener): (() => void) => {
        this.listeners.add(listener);
        return () => {
            this.listeners.delete(listener);
        };
    };

    dispose(): void {
        for (const unsubscribe of this.unsubscribes) {
            unsubscribe();
        }
        this.unsubscribes.length = 0;
        this.listeners.clear();
    }

    private emit(): void {
        for (const listener of this.listeners) {
            listener();
        }
    }
}
