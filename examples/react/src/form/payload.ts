import type { FieldNameOf, FormController, ValueOf } from "core-slz-form";
import type { VehicleOrderFields } from "./fields";
import { normalizePhone } from "@/formatter";

/** Ce que reçoit le serveur : renommages, réduction aux ids, `''` → `null` (B70). */
export interface VehicleOrderPayload {
    readonly number: string;
    readonly customer: {
        readonly email: string | null;
        readonly phone: string | null;
        readonly contact: string | null;
    };
    readonly delivery: {
        readonly country: string;
        readonly region: string | null;
        readonly postcode: string | null;
        readonly city: string | null;
        readonly plate: string | null;
        readonly dealerCode: string | null;
    };
    readonly vehicle: {
        readonly brand: string;
        readonly model: string;
        readonly trim: string | null;
        readonly optionPack: string | null;
        readonly gps: boolean;
        readonly sunroof: boolean;
        readonly version: string | null;
        readonly category: string | null;
        readonly vin: string | null;
    };
    readonly advisorId: string | null;
    readonly dealershipId: string | null;
    readonly financing: { readonly monthlyAmount: number; readonly currency: string } | null;
    readonly tradeInPlate: string | null;
    readonly internalNote: string | null;
    readonly referralCode?: string | null;
}

/**
 * Le sous-ensemble qu'envoie, sur le web, un profil autre que chef des ventes :
 * ce qui lui reste éditable en édition (B18), vers un PATCH et non un PUT (B73).
 */
export type VehicleOrderPatch = Pick<VehicleOrderPayload, "financing">;

type Name = FieldNameOf<VehicleOrderFields>;

const nullable = (value: string | undefined): string | null => (value === undefined || value.trim() === "" ? null : value);

/**
 * Construit le payload **sans un seul `as`** : chaque lecture passe par
 * `form.get(name)`, typé depuis la carte. Une clé fautive ne compile pas (B72).
 *
 * `form.values()` reste un `Record<string, unknown>` — c'est l'issue #45 ; en
 * attendant, cette lecture champ par champ est le chemin typé.
 */
export function toVehicleOrderPayload(form: FormController<VehicleOrderFields>): VehicleOrderPayload {
    const read = <K extends Name>(name: K): ValueOf<VehicleOrderFields[K]> | undefined => form.get(name)?.snapshot.value;

    const financing = read("financing") === true;
    // Présent en création seulement (B12) : le mode est un champ du formulaire, il dit si le code existe.
    const referral = read("mode") === "create" ? { referralCode: nullable(read("referralCode")) } : {};

    return {
        number: read("orderNumber") ?? "",
        customer: {
            email: nullable(read("customerEmail")),
            phone: nullable(normalizePhone(read("customerPhone") ?? "") ?? undefined),
            contact: nullable(read("customerContact")),
        },
        delivery: {
            country: read("deliveryCountry") ?? "",
            region: nullable(read("deliveryRegion")),
            postcode: nullable(read("postcode")),
            city: nullable(read("deliveryCity")),
            plate: nullable(read("plate")),
            dealerCode: nullable(read("dealerCode")),
        },
        vehicle: {
            brand: read("brand") ?? "",
            model: read("model") ?? "",
            trim: nullable(read("trim")),
            optionPack: nullable(read("optionPack")),
            gps: read("gps") === true,
            sunroof: read("sunroof") === true,
            version: nullable(read("version")),
            category: nullable(read("category")),
            vin: nullable(read("vin")),
        },
        advisorId: nullable(read("advisor")),
        dealershipId: nullable(read("dealership")),
        financing: financing
            ? { monthlyAmount: read("monthlyAmount") ?? 0, currency: read("currency") ?? "" }
            : null,
        tradeInPlate: read("tradeIn") === true ? nullable(read("tradeInPlate")) : null,
        internalNote: nullable(read("internalNote")),
        ...referral,
    };
}

export function toVehicleOrderPatch(form: FormController<VehicleOrderFields>): VehicleOrderPatch {
    const { financing } = toVehicleOrderPayload(form);
    return { financing };
}
