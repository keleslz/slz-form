import type { Field } from "core-slz-form";
import type { AdvisorRecord, DealerRecord, OptionPackRecord } from "@/api";

/**
 * Commande de véhicule : la carte des champs.
 *
 * Ce formulaire suit une spécification fictive de 80 comportements, B1 à B80,
 * du genre de ceux qu'un back-office accumule : préremplissages, listes
 * dépendantes, verrous par rôle, vérifications distantes. Les tests de
 * `test/scenarios.test.tsx` les rejouent un par un, sur les deux implémentations.
 */

export type OrderMode = "create" | "edit";
export const CHANNELS = ["dealer", "web"] as const;
export type Channel = (typeof CHANNELS)[number];
export const ROLES = ["seller", "salesManager", "trainee"] as const;
export type Role = (typeof ROLES)[number];

/** Ce qu'un `<select>` renvoie est une chaîne : la garde la rend typée sans cast. */

/** Les rôles tels que la barre de contexte les propose : une option par valeur de `ROLES`. */
export const ROLE_OPTIONS = [
    { value: "seller", label: "Vendeur" },
    { value: "salesManager", label: "Chef des ventes" },
    { value: "trainee", label: "Stagiaire" },
] as const satisfies readonly { value: Role; label: string }[];

/** Les canaux tels que la barre de contexte les propose : une option par valeur de `CHANNELS`. */
export const CHANNEL_OPTIONS = [
    { value: "dealer", label: "Concession" },
    { value: "web", label: "Web" },
] as const satisfies readonly { value: Channel; label: string }[];

/** Une version, rattachée à sa catégorie : le select groupé qui écrit deux valeurs (B35). */
export interface VersionRecord {
    readonly category: string;
}

/**
 * Le contexte d'application — mode, canal, rôle, toggles — est porté par des
 * champs **que la vue ne rend pas**. Tout behavior peut les observer
 * (`hideWhen`, `lockWhile`), et on les change comme n'importe quel champ :
 * rien à ajouter au moteur.
 *
 * `mode` aussi : la page le pose à l'ouverture, et ce qui en dépend le lit
 * comme un champ observé — le validateur du n° de commande se diffère en
 * édition, le préremplissage ne joue qu'en création. Le seul effet structurel,
 * le champ `referralCode` présent en création seulement, est une question de
 * rendu : la vue ne le rend pas en édition.
 *
 * Montés ou non, ils n'ont ni règle ni behavior : ils ne pèsent pas sur la
 * validité, et le payload typé (`toVehicleOrderPayload`) est ce qui les tient
 * hors de l'envoi.
 */
export type VehicleOrderContext = {
    mode: OrderMode;
    channel: Channel;
    role: Role;
    /** La numérotation automatique attribue le n° de commande (B23). */
    autoNumbering: boolean;
    /** Feature toggle de la reprise de l'ancien véhicule (B10). */
    tradeInEnabled: boolean;
    /** Une commande déjà livrée masque le financement (B11). */
    delivered: boolean;
    /** L'id de la commande en édition — filtre certaines listes (B43). */
    orderId: string;
};

/**
 * Un `type` et non une `interface` : seule la première porte la signature
 * d'index implicite qu'attend `FieldsShape`.
 */
export type VehicleOrderFields = VehicleOrderContext & {
    // ── identification ──
    orderNumber: string;
    /** Présent en création seulement (B12). */
    referralCode: string;

    // ── client ──
    customerEmail: string;
    customerPhone: string;
    customerContact: string;

    // ── livraison ──
    deliveryCountry: string;
    deliveryRegion: string;
    postcode: string;
    deliveryCity: string;
    /** Stockée compacte (`AB123CD`), affichée formatée (B60). */
    plate: string;

    // ── concessionnaire livreur : 5 champs invisibles sur le canal web (B7) ──
    dealerSearch: Field<string, DealerRecord>;
    dealerCodeSearch: Field<string, DealerRecord>;
    dealerName: string;
    dealerCode: string;
    dealerAddress: string;

    // ── véhicule ──
    brand: string;
    model: string;
    trim: string;
    optionPack: Field<string, OptionPackRecord>;
    gps: boolean;
    sunroof: boolean;
    version: Field<string, VersionRecord>;
    category: string;
    vin: string;

    // ── équipe ──
    advisorSearch: string;
    advisor: Field<string, AdvisorRecord>;
    dealership: string;

    // ── financement ──
    financing: boolean;
    monthlyAmount: number;
    currency: string;

    // ── reprise (feature toggle) ──
    tradeIn: boolean;
    tradeInPlate: string;

    // ── interne ──
    internalNote: string;
};

export type ContextName = keyof VehicleOrderContext;

export const CONTEXT_NAMES: readonly ContextName[] = [
    "mode", "channel", "role", "autoNumbering", "tradeInEnabled", "delivered", "orderId",
];

/** Les 5 champs du concessionnaire, masqués ensemble sur le canal web (B7). */
export const DEALER_FIELDS = [
    "dealerSearch", "dealerCodeSearch", "dealerName", "dealerCode", "dealerAddress",
] as const satisfies readonly (keyof VehicleOrderFields)[];

export const DEFAULT_CONTEXT: VehicleOrderContext = {
    mode: "create",
    channel: "dealer",
    role: "seller",
    autoNumbering: true,
    tradeInEnabled: true,
    delivered: false,
    orderId: "",
};

/** Les pays servis, la seule liste statique du formulaire. */
export const COUNTRY_OPTIONS = [
    { value: "FR", label: "France" },
    { value: "DE", label: "Allemagne" },
    { value: "ES", label: "Espagne" },
    { value: "CH", label: "Suisse" },
] as const;
