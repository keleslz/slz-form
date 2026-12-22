import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Option } from "@/api/types";
import {
    checkOrderNumber,
    getAdvisor,
    getDealer,
    listAdvisors,
    listBrands,
    listCurrencies,
    listDealerships,
    listModels,
    listOptionPacks,
    listRegions,
    listTrims,
    listVersions,
    nextOrderNumber,
    searchDealers,
    searchDealersByCode,
    type AdvisorRecord,
    type DealerRecord,
    type ListItem,
    type OptionPackRecord,
    type VersionItem,
} from "@/api";
import { CHANNEL_OPTIONS, ROLE_OPTIONS, type OrderMode } from "@/form/fields";
import { normalizePhone } from "@/formatter";
import type { VehicleOrderRecord } from "@/form/record";
import * as rules from "./rules";
import {
    COUNTRY_OPTIONS,
    FIELD_NAMES,
    initialContext,
    type FieldName,
    type OrderContextState,
    type Values,
    type Viewable,
    type ViewName,
} from "./values";

/**
 * La commande de véhicule **sans moteur** : `useState`, `useRef`, `useEffect`,
 * et des gestionnaires qui propagent à la main.
 *
 * Tout ce que l'onglet slz-form déclare champ par champ est ici, dans un seul
 * hook : la numérotation au montage, les listes dépendantes, les
 * préremplissages, les verrous, les masquages, les jetons de course, les
 * débounces, l'attente des vérifications en vol à la soumission, la garde du
 * double envoi. Même comportement, même balisage ; seule la gestion d'état
 * diffère. Le code est long parce que c'est ce qu'il faut écrire.
 */

export type Status = "idle" | "submitting" | "submitted";
export type Verdict = "valid" | "error" | "pending" | "unverified";

/**
 * La vue d'un champ, typée par son **nom** : `field("customerPhone")` ne se passe
 * pas à `<TextField name="customerEmail">`. Les gestionnaires sont des méthodes,
 * pour qu'une vue d'un nom précis se lise comme la vue de n'importe quel champ
 * du même type de valeur.
 */
export interface FieldView<K extends ViewName> {
    readonly name: K;
    readonly value: Viewable[K];
    readonly options: readonly Option[];
    readonly hidden: boolean;
    readonly locked: boolean;
    readonly readonly: boolean;
    readonly loading: boolean;
    readonly required: boolean;
    /** Le message à **afficher** : touché et en erreur. */
    readonly error: string | undefined;
    readonly verdict: Verdict;
    onChange(next: Viewable[K]): void;
    onBlur(): void;
}

interface Lists {
    regions: readonly ListItem[];
    brands: readonly ListItem[];
    models: readonly ListItem[];
    trims: readonly ListItem[];
    packs: readonly OptionPackRecord[];
    versions: readonly VersionItem[];
    advisors: readonly AdvisorRecord[];
    dealerships: readonly ListItem[];
    currencies: readonly ListItem[];
    dealerSuggestions: readonly DealerRecord[];
    dealerCodeSuggestions: readonly DealerRecord[];
}

const EMPTY_LISTS: Lists = {
    regions: [], brands: [], models: [], trims: [], packs: [], versions: [],
    advisors: [], dealerships: [], currencies: [], dealerSuggestions: [], dealerCodeSuggestions: [],
};

type Flags = Partial<Record<FieldName, true>>;
type Remote = Partial<Record<"orderNumber" | "advisor", string>>;
type Server = Partial<Record<"orderNumber" | "plate", string>>;

const REQUIRED: readonly FieldName[] = ["orderNumber", "deliveryCountry", "brand", "model", "internalNote"];
const DEALER_FIELDS: readonly FieldName[] = ["dealerSearch", "dealerCodeSearch", "dealerName", "dealerCode", "dealerAddress"];
const FINANCING_FIELDS: readonly FieldName[] = ["financing", "monthlyAmount", "currency"];
const TRADE_IN_FIELDS: readonly FieldName[] = ["tradeIn", "tradeInPlate"];
/** Le stagiaire ne voit que l'identification, le client et la livraison (B14). */
const TRAINEE_HIDDEN_FIELDS: readonly FieldName[] = [
    "dealerSearch", "dealerCodeSearch", "dealerName", "dealerCode", "dealerAddress",
    "brand", "model", "trim", "optionPack", "gps", "sunroof", "version", "category", "vin",
    "advisorSearch", "advisor", "dealership", "tradeIn", "tradeInPlate",
];
const CUSTOMER_FIELDS: readonly FieldName[] = ["customerEmail", "customerPhone", "customerContact"];
/** Chargement visible mais champ utilisable : la liste des conseillers, les suggestions. */
const OPEN_WHILE_BUSY: readonly FieldName[] = ["advisor", "dealerSearch", "dealerCodeSearch"];

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

interface Judged {
    readonly verdict: Verdict;
    readonly message?: string;
}

/**
 * Le verdict de chaque champ, recalculé en entier à chaque fois : requis,
 * format, constat distant, constat serveur, vérification en vol. Une fonction
 * pure, parce que la soumission doit juger l'état **frais** après ses attentes,
 * et pas la fermeture du rendu qui l'a déclenchée.
 */
function judge(params: {
    values: Values;
    mounted: readonly FieldName[];
    remote: Remote;
    server: Server;
    checking: Flags;
    unverified: Flags;
}): Partial<Record<FieldName, Judged>> {
    const { values, remote, server, checking, unverified } = params;
    const country = values.deliveryCountry;
    const message = (name: FieldName): string | undefined => {
        const missing = REQUIRED.includes(name) ? rules.required(values[name]) : undefined;
        if (missing !== undefined) {
            return missing;
        }
        switch (name) {
            case "orderNumber": return rules.orderNumberFormat(values.orderNumber) ?? remote.orderNumber ?? server.orderNumber;
            case "customerEmail": return rules.emailFormat(values.customerEmail);
            case "customerPhone": return rules.phoneFormat(values.customerPhone);
            case "postcode": return rules.postcodeFormat(values.postcode, country);
            case "plate": return rules.plateFormat(values.plate) ?? server.plate;
            case "tradeInPlate": return rules.plateFormat(values.tradeInPlate);
            case "vin": return rules.vinChecksum(values.vin);
            case "advisor": return remote.advisor;
            case "monthlyAmount": return rules.monthlyAmount(values.monthlyAmount, values.financing === true);
            default: return undefined;
        }
    };
    const result: Partial<Record<FieldName, Judged>> = {};
    for (const name of params.mounted) {
        const text = message(name);
        result[name] = text !== undefined ? { verdict: "error", message: text }
            : checking[name] ? { verdict: "pending" }
            : unverified[name] ? { verdict: "unverified" }
            : { verdict: "valid" };
    }
    return result;
}

/** La visibilité ne dépend que du contexte : la même règle sert au rendu et à la soumission. */
function isHidden(name: FieldName, ctx: OrderContextState): boolean {
    if (ctx.role === "trainee" && TRAINEE_HIDDEN_FIELDS.includes(name)) {
        return true;
    }
    if (DEALER_FIELDS.includes(name)) {
        return ctx.channel === "web";
    }
    if (FINANCING_FIELDS.includes(name)) {
        return ctx.delivered || ctx.role === "trainee";
    }
    if (TRADE_IN_FIELDS.includes(name)) {
        return !ctx.tradeInEnabled;
    }
    if (name === "internalNote") {
        return ctx.role !== "salesManager";
    }
    return false;
}

export function useVehicleOrder(mode: OrderMode) {
    // ── l'état : six morceaux, parce que React n'en tient qu'un à la fois ──
    const [values, setValues] = useState<Values>({});
    const [context, setContextState] = useState<OrderContextState>(() => initialContext(mode));
    const [touched, setTouched] = useState<Flags>({});
    const [lists, setLists] = useState<Lists>(EMPTY_LISTS);
    const [busy, setBusy] = useState<Flags>({});
    const [remote, setRemote] = useState<Remote>({});
    const [server, setServer] = useState<Server>({});
    const [checking, setChecking] = useState<Flags>({});
    const [unverified, setUnverified] = useState<Flags>({});
    const [status, setStatus] = useState<Status>("idle");
    /** Incrémentée par `reset` et par le chargement d'un enregistrement : les effets de montage rejouent. */
    const [generation, setGeneration] = useState(0);

    // ── les miroirs : ce qu'un callback asynchrone doit lire **après** un await ──
    const valuesRef = useRef(values);
    const contextRef = useRef(context);
    const listsRef = useRef(lists);
    const statusRef = useRef(status);
    const remoteRef = useRef(remote);
    const serverRef = useRef(server);
    const checkingRef = useRef(checking);
    const unverifiedRef = useRef(unverified);
    // Valeurs, contexte et statut sont écrits dans leur ref **au moment** du
    // `setState`, par le code qui le fait : les recopier ici, après le rendu,
    // écraserait une écriture arrivée entre le commit et cet effet.
    useEffect(() => {
        listsRef.current = lists;
        remoteRef.current = remote;
        serverRef.current = server;
        checkingRef.current = checking;
        unverifiedRef.current = unverified;
    });

    // ── la plomberie : jetons de course, débounces, appels en vol ──
    const tokens = useRef<Record<string, number>>({});
    const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
    const scheduled = useRef<Record<string, () => void>>({});
    const inflight = useRef(new Set<Promise<unknown>>());

    const setFlag = useCallback((set: (update: (flags: Flags) => Flags) => void, name: FieldName, on: boolean) => {
        set((flags) => {
            if ((flags[name] === true) === on) {
                return flags;
            }
            const next = { ...flags };
            if (on) {
                next[name] = true;
            } else {
                delete next[name];
            }
            return next;
        });
    }, []);

    /** Un nouveau jeton pour `key` : tout ce qui courait sous l'ancien est périmé. */
    const begin = useCallback((key: string) => {
        const token = (tokens.current[key] ?? 0) + 1;
        tokens.current[key] = token;
        return () => tokens.current[key] === token;
    }, []);

    /**
     * Un appel distant, avec tout ce qu'il faut autour : le jeton, le débounce,
     * le drapeau de chargement sur les champs concernés, l'inscription dans les
     * appels en vol pour que la soumission puisse les attendre.
     */
    const remoteCall = useCallback(<R,>(params: {
        key: string;
        busy?: readonly FieldName[];
        delay?: number;
        fetch: () => Promise<R>;
        then: (result: R) => void;
        fail?: () => void;
    }) => {
        const { key, delay = 0, busy: busyFields = [] } = params;
        const fresh = begin(key);
        clearTimeout(timers.current[key]);
        delete scheduled.current[key];
        busyFields.forEach((name) => setFlag(setBusy, name, true));

        const go = () => {
            clearTimeout(timers.current[key]);
            delete scheduled.current[key];
            if (!fresh()) {
                return;
            }
            const promise = params.fetch()
                .then(
                    (result) => { if (fresh()) { params.then(result); } },
                    () => { if (fresh()) { params.fail?.(); } },
                )
                .finally(() => {
                    inflight.current.delete(promise);
                    if (fresh()) {
                        busyFields.forEach((name) => setFlag(setBusy, name, false));
                    }
                });
            inflight.current.add(promise);
        };

        if (delay > 0) {
            scheduled.current[key] = go;
            timers.current[key] = setTimeout(go, delay);
        } else {
            go();
        }
    }, [begin, setFlag]);

    const cancel = useCallback((key: string, busyFields: readonly FieldName[] = []) => {
        begin(key);
        clearTimeout(timers.current[key]);
        delete scheduled.current[key];
        busyFields.forEach((name) => setFlag(setBusy, name, false));
    }, [begin, setFlag]);

    // ── les chargements, un par liste ──
    const loadRegions = useCallback(() => remoteCall({
        key: "regions", busy: ["deliveryRegion"],
        fetch: () => listRegions(valuesRef.current.deliveryCountry ?? ""),
        then: (regions) => setLists((l) => ({ ...l, regions })),
        fail: () => setLists((l) => ({ ...l, regions: [] })),
    }), [remoteCall]);

    const loadBrands = useCallback(() => remoteCall({
        key: "brands", busy: ["brand"],
        fetch: () => listBrands(),
        then: (brands) => setLists((l) => ({ ...l, brands })),
        fail: () => setLists((l) => ({ ...l, brands: [] })),
    }), [remoteCall]);

    const loadModels = useCallback(() => remoteCall({
        key: "models", busy: ["model"],
        fetch: () => listModels(valuesRef.current.brand ?? ""),
        then: (models) => setLists((l) => ({ ...l, models })),
        fail: () => setLists((l) => ({ ...l, models: [] })),
    }), [remoteCall]);

    // Une écriture programmée : comme `change`, sans marquer touché. Elle
    // propage aux dépendants, donc elle est déclarée plus bas avec eux.
    const assignRef = useRef<(name: FieldName, next: Values[FieldName]) => void>(() => undefined);

    /** Les packs ; une valeur posée avant la liste (enregistrement chargé) dérive GPS et toit une fois la liste connue (B34). */
    const loadPacks = useCallback(() => remoteCall({
        key: "packs", busy: ["optionPack"],
        fetch: () => listOptionPacks(),
        then: (packs) => {
            setLists((l) => ({ ...l, packs }));
            if (valuesRef.current.optionPack !== undefined) {
                const pack = packs.find((candidate) => candidate.id === valuesRef.current.optionPack);
                assignRef.current("gps", pack?.gps);
                assignRef.current("sunroof", pack?.sunroof);
            }
        },
        fail: () => setLists((l) => ({ ...l, packs: [] })),
    }), [remoteCall]);

    /** Les versions ; même chose pour la catégorie (B35). */
    const loadVersions = useCallback(() => remoteCall({
        key: "versions", busy: ["version"],
        fetch: () => listVersions(),
        then: (versions) => {
            setLists((l) => ({ ...l, versions }));
            if (valuesRef.current.version !== undefined) {
                const version = versions.find((candidate) => candidate.value === valuesRef.current.version);
                assignRef.current("category", version?.category);
            }
        },
        fail: () => setLists((l) => ({ ...l, versions: [] })),
    }), [remoteCall]);

    const loadDealerships = useCallback(() => remoteCall({
        key: "dealerships", busy: ["dealership"],
        fetch: () => listDealerships({
            country: valuesRef.current.deliveryCountry ?? "",
            orderId: contextRef.current.orderId,
        }),
        then: (dealerships) => setLists((l) => ({ ...l, dealerships })),
        fail: () => setLists((l) => ({ ...l, dealerships: [] })),
    }), [remoteCall]);

    /** Liste distante paginée, utilisable pendant le chargement ; la référence courante est toujours dedans (B42, B44). */
    const loadAdvisors = useCallback((delay: number) => remoteCall({
        key: "advisors", busy: ["advisor"], delay,
        fetch: () => listAdvisors(valuesRef.current.advisorSearch ?? "", { includeId: valuesRef.current.advisor }),
        then: (advisors) => setLists((l) => ({ ...l, advisors })),
        fail: () => setLists((l) => ({ ...l, advisors: [] })),
    }), [remoteCall]);

    /** La finition : liste rechargée, première valeur par défaut si vide, figée si unique (B27, B32). */
    const loadTrims = useCallback(() => remoteCall({
        key: "trims", busy: ["trim"],
        fetch: () => listTrims(valuesRef.current.model ?? ""),
        then: (trims) => {
            setLists((l) => ({ ...l, trims }));
            const first = trims[0];
            if (first !== undefined && valuesRef.current.trim === undefined) {
                assignRef.current("trim", first.value);
            }
        },
        fail: () => setLists((l) => ({ ...l, trims: [] })),
    }), [remoteCall]);

    /** La devise : par défaut la première, seulement si le champ est vide (B33). */
    const loadCurrencies = useCallback(() => remoteCall({
        key: "currencies", busy: ["currency"],
        fetch: () => listCurrencies(valuesRef.current.deliveryCountry ?? ""),
        then: (currencies) => {
            setLists((l) => ({ ...l, currencies }));
            const first = currencies[0];
            if (first !== undefined && valuesRef.current.currency === undefined) {
                assignRef.current("currency", first.value);
            }
        },
        fail: () => setLists((l) => ({ ...l, currencies: [] })),
    }), [remoteCall]);

    // ── les vérifications distantes ──
    /** Le n° : format, puis existence côté serveur ; en édition, une seule vérification par salve (B46, B51). */
    const verifyOrderNumber = useCallback(() => {
        const value = valuesRef.current.orderNumber;
        setFlag(setUnverified, "orderNumber", false);
        if (value === undefined || rules.orderNumberFormat(value) !== undefined || value.trim() === "") {
            cancel("check-order");
            setRemote((r) => (r.orderNumber === undefined ? r : { ...r, orderNumber: undefined }));
            setFlag(setChecking, "orderNumber", false);
            return;
        }
        // Le verdict précédent reste affiché pendant l'appel, comme en face : le
        // moteur garde les constats d'un validateur tant qu'il est `loading`.
        setFlag(setChecking, "orderNumber", true);
        remoteCall({
            key: "check-order",
            delay: contextRef.current.mode === "edit" ? 300 : 0,
            fetch: () => checkOrderNumber(value, { mode: contextRef.current.mode, orderId: contextRef.current.orderId }),
            then: (check) => {
                // Le verdict vaut pour **cette** valeur ; une frappe plus récente a repris un jeton (B41, B49).
                setRemote((r) => ({ ...r, orderNumber: check.status === "taken" ? rules.ORDER_NUMBER_TAKEN : undefined }));
                setFlag(setChecking, "orderNumber", false);
            },
            fail: () => {
                // Une erreur HTTP ne fige rien : « non vérifié » bloque la soumission, le formulaire rend la main (B50).
                setFlag(setUnverified, "orderNumber", true);
                setFlag(setChecking, "orderNumber", false);
            },
        });
    }, [cancel, remoteCall, setFlag]);

    /** Une référence vers un conseiller inactif bloque, même sur un champ facultatif (B65). */
    const checkAdvisor = useCallback(() => {
        const value = valuesRef.current.advisor;
        setFlag(setUnverified, "advisor", false);
        if (value === undefined || value === "") {
            cancel("check-advisor");
            setRemote((r) => (r.advisor === undefined ? r : { ...r, advisor: undefined }));
            setFlag(setChecking, "advisor", false);
            return;
        }
        setFlag(setChecking, "advisor", true);
        remoteCall({
            key: "check-advisor",
            fetch: () => getAdvisor(value),
            then: (advisor) => {
                setRemote((r) => ({ ...r, advisor: advisor !== undefined && !advisor.active ? rules.ADVISOR_INACTIVE : undefined }));
                setFlag(setChecking, "advisor", false);
            },
            fail: () => {
                setFlag(setUnverified, "advisor", true); // comme en face : non vérifié, donc bloquant
                setFlag(setChecking, "advisor", false);
            },
        });
    }, [cancel, remoteCall, setFlag]);

    // ── les préremplissages ──
    /** Les trois champs du client, figés pendant la vérification, remplis depuis un brouillon (B22, B46, B47). */
    const lookupCustomer = useCallback(() => {
        const orderNumber = valuesRef.current.orderNumber;
        const before = {
            customerEmail: valuesRef.current.customerEmail,
            customerPhone: valuesRef.current.customerPhone,
            customerContact: valuesRef.current.customerContact,
        };
        remoteCall({
            key: "lookup-customer", busy: CUSTOMER_FIELDS, delay: 300,
            fetch: async () => {
                if (!orderNumber) {
                    return undefined;
                }
                const check = await checkOrderNumber(orderNumber, { mode: contextRef.current.mode, orderId: contextRef.current.orderId });
                return check.status === "draft" ? check.customer : undefined;
            },
            then: (customer) => {
                if (customer === undefined) {
                    return;
                }
                // Le préremplissage passe par-dessus la saisie, sauf si l'utilisateur a tapé pendant l'appel (B47).
                const current = valuesRef.current;
                if (Object.is(current.customerEmail, before.customerEmail)) {
                    assignRef.current("customerEmail", customer.email);
                }
                if (Object.is(current.customerPhone, before.customerPhone)) {
                    assignRef.current("customerPhone", customer.phone);
                }
                if (Object.is(current.customerContact, before.customerContact)) {
                    assignRef.current("customerContact", customer.contact);
                }
            },
        });
    }, [remoteCall]);

    /**
     * Nom, code, adresse et pays depuis le concessionnaire choisi (B36). Deux
     * recherches remplissent le même ensemble (B37) : celle qui vient de changer
     * est la seule lue, donc un choix par code après un choix par nom remplace
     * bien le concessionnaire.
     */
    const lookupDealer = useCallback((source: "dealerSearch" | "dealerCodeSearch") => {
        const id = valuesRef.current[source];
        // En édition le pays est verrouillé : le concessionnaire ne le réécrit pas (B17).
        const targets: readonly FieldName[] = contextRef.current.mode === "edit"
            ? ["dealerName", "dealerCode", "dealerAddress"]
            : ["dealerName", "dealerCode", "dealerAddress", "deliveryCountry"];
        const before = { ...valuesRef.current };
        remoteCall({
            key: "lookup-dealer", busy: targets, delay: 250,
            fetch: () => (id ? getDealer(id) : Promise.resolve(undefined)),
            then: (dealer) => {
                if (dealer === undefined) {
                    return;
                }
                const picked: Partial<Values> = {
                    dealerName: dealer.name, dealerCode: dealer.code, dealerAddress: dealer.address, deliveryCountry: dealer.country,
                };
                for (const target of targets) {
                    if (Object.is(valuesRef.current[target], before[target])) {
                        assignRef.current(target, picked[target]);
                    }
                }
            },
        });
    }, [remoteCall]);

    const suggestDealers = useCallback((byCode: boolean) => {
        const key = byCode ? "suggest-code" : "suggest-name";
        const field: FieldName = byCode ? "dealerCodeSearch" : "dealerSearch";
        const listKey = byCode ? "dealerCodeSuggestions" : "dealerSuggestions";
        const query = valuesRef.current[field] ?? "";
        remoteCall({
            key, busy: [field], delay: 250,
            // Minimum de caractères, debounce, et la frappe n'est jamais bloquée (B38, B39).
            fetch: () => (query.length < 2 ? Promise.resolve([]) : byCode ? searchDealersByCode(query) : searchDealers(query)),
            then: (dealers) => setLists((l) => ({ ...l, [listKey]: dealers })),
            fail: () => setLists((l) => ({ ...l, [listKey]: [] })),
        });
    }, [remoteCall]);

    // ── la propagation : ce que le moteur fait par le graphe, ici par un switch ──
    const clearField = useCallback((name: FieldName) => {
        setFlag(setTouched, name, false);
        assignRef.current(name, undefined);
    }, [setFlag]);

    const propagate = useCallback((name: FieldName, previous: Values[FieldName]) => {
        switch (name) {
            case "orderNumber":
                verifyOrderNumber();
                lookupCustomer();
                break;
            case "deliveryCountry":
                // Passer d'un pays à un autre vide trois dépendants sans les toucher (B29) ;
                // un pays qui arrive sur du vide, ou qui s'efface, ne vide rien — la
                // règle de `clearOn` côté moteur. Les listes, elles, rechargent toujours.
                if (previous !== undefined && previous !== "" && valuesRef.current.deliveryCountry) {
                    clearField("postcode");
                    clearField("deliveryCity");
                    clearField("plate");
                }
                clearField("deliveryRegion");
                loadRegions();
                clearField("currency");
                loadCurrencies();
                clearField("dealership");
                loadDealerships();
                loadAdvisors(300);
                break;
            case "brand":
                clearField("model");
                loadModels();
                break;
            case "model":
                clearField("trim");
                loadTrims();
                break;
            case "optionPack": {
                const pack = listsRef.current.packs.find((candidate) => candidate.id === valuesRef.current.optionPack);
                assignRef.current("gps", pack?.gps);
                assignRef.current("sunroof", pack?.sunroof);
                break;
            }
            case "version": {
                const version = listsRef.current.versions.find((candidate) => candidate.value === valuesRef.current.version);
                assignRef.current("category", version?.category);
                break;
            }
            case "dealerSearch":
                suggestDealers(false);
                lookupDealer("dealerSearch");
                break;
            case "dealerCodeSearch":
                suggestDealers(true);
                lookupDealer("dealerCodeSearch");
                break;
            case "advisorSearch":
                loadAdvisors(300);
                break;
            case "advisor":
                checkAdvisor();
                break;
            default:
                break;
        }
    }, [checkAdvisor, verifyOrderNumber, clearField, loadAdvisors, loadCurrencies, loadDealerships, loadModels, loadRegions, loadTrims, lookupCustomer, lookupDealer, suggestDealers]);

    const assign = useCallback((name: FieldName, next: Values[FieldName]) => {
        if (Object.is(valuesRef.current[name], next)) {
            return;
        }
        const previous = valuesRef.current[name];
        valuesRef.current = { ...valuesRef.current, [name]: next };
        setValues(valuesRef.current);
        // Les constats du serveur s'effacent dès que la valeur change (B69).
        if (name === "orderNumber" || name === "plate") {
            setServer((s) => (s[name] === undefined ? s : { ...s, [name]: undefined }));
        }
        propagate(name, previous);
    }, [propagate]);
    useEffect(() => {
        assignRef.current = assign;
    }, [assign]);

    const change = useCallback((name: FieldName, next: Values[FieldName]) => {
        setFlag(setTouched, name, true);
        assign(name, next);
    }, [assign, setFlag]);

    const blur = useCallback((name: FieldName) => {
        setFlag(setTouched, name, true);
    }, [setFlag]);

    const setContext = useCallback((patch: Partial<OrderContextState>) => {
        contextRef.current = { ...contextRef.current, ...patch };
        setContextState(contextRef.current);
        if (patch.orderId !== undefined) {
            loadDealerships();
        }
    }, [loadDealerships]);

    // ── le montage : attribution du n°, listes chargées une fois (B23, B54), rejoué par reset ──
    useEffect(() => {
        const ctx = contextRef.current;
        if (ctx.mode === "create" && ctx.autoNumbering) {
            // Attribué au montage, pristine ; repli silencieux sur la saisie si l'appel échoue (B52).
            remoteCall({
                key: "next-number", busy: ["orderNumber"],
                fetch: () => nextOrderNumber(),
                then: (number) => assignRef.current("orderNumber", number),
            });
        } else {
            verifyOrderNumber();
        }
        loadBrands();
        loadModels();
        loadTrims();
        loadPacks();
        loadVersions();
        loadRegions();
        loadCurrencies();
        loadDealerships();
        loadAdvisors(0);
        if (valuesRef.current.advisor !== undefined) {
            checkAdvisor(); // un enregistrement chargé porte un conseiller à vérifier (B65)
        }

        return () => {
            // StrictMode monte deux fois : le premier passage est avorté, comme un démontage (B5).
            ["next-number", "brands", "models", "trims", "packs", "versions", "regions", "currencies", "dealerships", "advisors", "check-order", "check-advisor"]
                .forEach((key) => cancel(key));
        };
    }, [generation, cancel, checkAdvisor, verifyOrderNumber, loadAdvisors, loadBrands, loadCurrencies, loadDealerships, loadModels, loadPacks, loadRegions, loadTrims, loadVersions, remoteCall]);

    useEffect(() => {
        const pending = timers.current;
        return () => {
            Object.values(pending).forEach((timer) => clearTimeout(timer));
        };
    }, []);

    // ── lecture seule, visibilité, verrous : dérivés à chaque rendu ──
    const hidden = useCallback((name: FieldName): boolean => isHidden(name, context), [context]);

    /** Les champs qui existent : le code parrainage n'est pas déclaré en édition (B12). */
    const mounted = useMemo(() => FIELD_NAMES.filter((name) => name !== "referralCode" || mode === "create"), [mode]);

    const verdicts = useMemo(
        () => judge({ values, mounted, remote, server, checking, unverified }),
        [checking, mounted, remote, server, unverified, values],
    );

    /** Un champ masqué ne condamne pas la soumission ; visible, il bloque (B63). */
    // Une vérification en vol ne condamne pas : en face, le flag `valid` du
    // formulaire ne compte que les constats, pas l'activité.
    const valid = useMemo(
        () => mounted.every((name) => {
            const verdict = verdicts[name]?.verdict;
            return hidden(name) || verdict === "valid" || verdict === "pending";
        }),
        [hidden, mounted, verdicts],
    );

    const locked = useCallback((name: FieldName): boolean => {
        const ctx = context;
        const current = values;
        if (status === "submitting") {
            return true; // tout est verrouillé pendant l'envoi (B21)
        }
        if (busy[name] && !OPEN_WHILE_BUSY.includes(name)) {
            return true; // un select pendant le chargement de ses options, un champ pendant son préremplissage (B25)
        }
        // Sur le web, un profil autre que chef des ventes ne modifie rien en création (B17) ;
        // en édition, seul le financement lui reste ouvert (B18).
        if (ctx.channel === "web" && ctx.role !== "salesManager" && !(ctx.mode === "edit" && FINANCING_FIELDS.includes(name))) {
            return true;
        }
        switch (name) {
            case "orderNumber":
                return (ctx.mode === "create" && ctx.autoNumbering && current.orderNumber !== undefined)
                    || (ctx.mode === "edit" && ctx.channel === "web"); // B20, B23, B24
            case "deliveryCountry": return ctx.mode === "edit"; // le pays est fixé à la création
            case "model": return !current.brand; // B26
            case "trim": return lists.trims.length === 1; // B27
            case "dealership": return ctx.mode === "edit" && ctx.role !== "salesManager"; // B19
            case "tradeInPlate": return current.tradeIn !== true;
            default: return false;
        }
    }, [busy, context, lists, status, values]);

    const optionsOf = useCallback((name: FieldName): readonly Option[] => {
        const l = lists;
        switch (name) {
            case "deliveryCountry": return COUNTRY_OPTIONS;
            case "deliveryRegion": return l.regions;
            case "brand": return l.brands;
            case "model": return l.models;
            case "trim": return l.trims;
            case "optionPack": return l.packs.map((pack) => ({ value: pack.id, label: pack.label }));
            case "version": return l.versions;
            case "advisor": return l.advisors.map((advisor) => ({ value: advisor.id, label: advisor.name }));
            case "dealership": return l.dealerships;
            case "currency": return l.currencies;
            case "dealerSearch": return l.dealerSuggestions.map((dealer) => ({ value: dealer.id, label: dealer.name }));
            case "dealerCodeSearch": return l.dealerCodeSuggestions.map((dealer) => ({ value: dealer.id, label: dealer.code }));
            default: return [];
        }
    }, [lists]);

    /** Valeurs et contexte réunis : ce qu'une vue lit, quel que soit le champ. */
    const viewable: Viewable = useMemo(() => ({ ...context, ...values }), [context, values]);

    const field = useCallback(<K extends FieldName>(name: K): FieldView<K> => {
        const verdict = verdicts[name]?.verdict ?? "valid";
        return {
            name,
            value: viewable[name],
            options: optionsOf(name),
            hidden: hidden(name),
            locked: locked(name),
            readonly: name === "dealerAddress", // dérivé, jamais saisi (B15)
            // Un chargement ou une vérification en vol : visible dans les deux cas, comme le flag `loading` en face.
            loading: busy[name] === true || checking[name] === true,
            required: REQUIRED.includes(name),
            // « requis » n'est affiché qu'une fois le champ touché, mais le verdict existe dès le montage (B57).
            error: !touched[name] ? undefined
                : verdict === "error" ? verdicts[name]?.message
                : verdict === "unverified" ? rules.UNVERIFIED_MESSAGE
                : undefined,
            verdict,
            onChange: (next) => change(name, next),
            onBlur: () => blur(name),
        };
    }, [blur, busy, change, checking, hidden, locked, optionsOf, touched, viewable, verdicts]);

    /**
     * Les champs de contexte, vus comme les autres : la barre les rend avec les
     * mêmes composants. Rien ne les verrouille ni ne les valide ; rôle et canal
     * portent leur liste statique.
     */
    const contextField = useCallback(<K extends keyof OrderContextState>(name: K): FieldView<K> => ({
        name,
        value: viewable[name],
        options: name === "role" ? ROLE_OPTIONS : name === "channel" ? CHANNEL_OPTIONS : [],
        hidden: false,
        locked: false,
        readonly: false,
        loading: false,
        required: false,
        error: undefined,
        verdict: "valid",
        onChange: (next) => {
            const patch: Partial<OrderContextState> = {};
            patch[name] = next;
            setContext(patch);
        },
        onBlur: () => undefined,
    }), [setContext, viewable]);

    // ── soumission, remise à zéro, chargement ──
    const flush = useCallback(() => {
        Object.values(scheduled.current).forEach((go) => go());
    }, []);

    const settle = useCallback(async () => {
        const deadline = Date.now() + 10_000;
        while (inflight.current.size > 0 && Date.now() < deadline) {
            await Promise.allSettled([...inflight.current]);
            await tick(); // laisse React poser les états écrits par les `then`
        }
        await tick();
    }, []);

    const submit = useCallback(async (): Promise<boolean> => {
        if (statusRef.current === "submitting") {
            return false; // une double soumission est refusée (B78)
        }
        statusRef.current = "submitting";
        setStatus("submitting");
        setTouched(Object.fromEntries(mounted.map((name) => [name, true])));
        flush(); // les différés partent sans attendre (B40)
        await settle(); // la soumission attend les vérifications en vol (B45)

        // Le verdict, recalculé sur l'état **frais** : ce callback tient la
        // fermeture du rendu qui l'a déclenché, d'où les refs et la relecture.
        const judged = judge({
            values: valuesRef.current, mounted,
            remote: remoteRef.current, server: serverRef.current,
            checking: checkingRef.current, unverified: unverifiedRef.current,
        });
        const blocking = mounted.some((name) => !isHidden(name, contextRef.current) && judged[name]?.verdict !== "valid");
        if (blocking) {
            statusRef.current = "idle";
            setStatus("idle");
            return false;
        }
        statusRef.current = "submitted";
        setStatus("submitted");
        return true;
    }, [flush, mounted, settle]);

    /** Ce que le formulaire contient **maintenant** : à lire après `await submit()`, pas dans la fermeture du clic. */
    const current = useCallback(() => ({ values: valuesRef.current, context: contextRef.current }), []);

    /** Un échec pendant l'envoi ne laisse pas le formulaire désactivé (B76). */
    const release = useCallback(() => {
        statusRef.current = "idle";
        setStatus("idle");
    }, []);

    const reset = useCallback(() => {
        Object.keys(tokens.current).forEach((key) => cancel(key));
        valuesRef.current = {};
        setValues({});
        setTouched({});
        setBusy({});
        setRemote({});
        setServer({});
        setChecking({});
        setUnverified({});
        // Le contexte aussi : en face, ce sont des champs, et `form.reset()` les remet à leur valeur initiale.
        contextRef.current = initialContext(mode);
        setContextState(contextRef.current);
        statusRef.current = "idle";
        setStatus("idle");
        setGeneration((g) => g + 1);
    }, [cancel, mode]);

    /** L'enregistrement est posé champ par champ, pristine, puis le montage rejoue (B2). */
    const loadRecord = useCallback((record: VehicleOrderRecord) => {
        Object.keys(tokens.current).forEach((key) => cancel(key));
        valuesRef.current = {
            orderNumber: record.number,
            customerEmail: record.customerEmail,
            customerPhone: normalizePhone(record.customerPhone) ?? record.customerPhone, // B59
            customerContact: record.customerContact,
            deliveryCountry: record.deliveryCountry,
            deliveryRegion: record.deliveryRegion,
            postcode: record.postcode,
            deliveryCity: record.deliveryCity,
            plate: record.plate,
            brand: record.brand,
            model: record.model,
            trim: record.trim,
            optionPack: record.optionPack,
            version: record.version,
            vin: record.vin,
            advisor: record.advisorId,
            dealership: record.dealershipId,
            financing: record.financing !== undefined,
            monthlyAmount: record.financing?.monthlyAmount,
            currency: record.financing?.currency,
        };
        // Les dérivés suivent l'enregistrement : GPS et toit depuis le pack, la catégorie depuis la version (B34, B35).
        const pack = listsRef.current.packs.find((candidate) => candidate.id === record.optionPack);
        const version = listsRef.current.versions.find((candidate) => candidate.value === record.version);
        valuesRef.current = { ...valuesRef.current, gps: pack?.gps, sunroof: pack?.sunroof, category: version?.category };
        setValues(valuesRef.current);
        setTouched({});
        setBusy({});
        contextRef.current = { ...contextRef.current, orderId: record.id, delivered: record.delivered };
        setContextState(contextRef.current);
        setGeneration((g) => g + 1);
    }, [cancel]);

    /** Un 422 simulé : le constat du serveur est rattaché au champ, pas à un toast (B69). */
    const rejectFromServer = useCallback((message: string) => {
        setServer((s) => ({ ...s, orderNumber: message }));
    }, []);

    const anyLoading = Object.keys(busy).length > 0 || Object.keys(checking).length > 0;

    return {
        mode, values, context, setContext, field, contextField, mounted, verdicts, hidden,
        status, valid, anyLoading, submit, current, release, reset, loadRecord, rejectFromServer,
    };
}

export type VehicleOrderHook = ReturnType<typeof useVehicleOrder>;
