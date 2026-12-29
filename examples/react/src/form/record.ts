import type { FieldNameOf, FormController, ValueOf } from "core-slz-form";
import type { VehicleOrderFields } from "./fields";
import { normalizePhone } from "@/formatter";

/** Un enregistrement tel que le serveur le renvoie, avant normalisation (B2). */
export interface VehicleOrderRecord {
    readonly id: string;
    readonly number: string;
    readonly customerEmail: string;
    readonly customerPhone: string;
    readonly customerContact: string;
    readonly deliveryCountry: string;
    readonly deliveryRegion?: string;
    readonly postcode?: string;
    readonly deliveryCity?: string;
    readonly plate?: string;
    readonly brand: string;
    readonly model: string;
    readonly trim?: string;
    readonly optionPack?: string;
    readonly version?: string;
    readonly vin?: string;
    readonly advisorId?: string;
    readonly dealershipId?: string;
    readonly financing?: { readonly monthlyAmount: number; readonly currency: string };
    readonly delivered: boolean;
}

/**
 * Charge un enregistrement dans le formulaire, champ par champ et typé.
 *
 * `reset(value)` pose la valeur **sans toucher le champ** : il repart
 * `pristine`, ses behaviors rejouent leur montage (B2). Appelable à tout
 * moment : une relecture après enregistrement resynchronise le formulaire
 * entier (B3). Chaque champ hors contexte est posé, `undefined` pour ceux que
 * l'enregistrement ne porte pas, pour qu'aucune valeur d'avant ne survive.
 *
 * Limite connue : la valeur initiale déclarée à la création ne bouge pas, donc
 * un `form.reset()` ultérieur revient au formulaire vide, pas à
 * l'enregistrement chargé. Le test B3 le marque comme un trou.
 */
export function loadVehicleOrderRecord(form: FormController<VehicleOrderFields>, record: VehicleOrderRecord): void {
    const set = <K extends FieldNameOf<VehicleOrderFields>>(name: K, value: ValueOf<VehicleOrderFields[K]> | undefined) =>
        form.get(name)?.reset(value);

    // L'ordre porte : un parent avant ses enfants. `resetOnReload` vide l'enfant
    // à chaque changement du parent, et `clearOn` quand il passe d'une valeur à
    // une autre — charger une commande par-dessus une autre, d'un autre pays,
    // effacerait un `postcode` posé avant `deliveryCountry`.
    set("orderId", record.id);
    set("delivered", record.delivered);
    set("orderNumber", record.number);
    set("referralCode", undefined);
    set("customerEmail", record.customerEmail);
    // La normalisation s'applique aussi à la valeur initiale (B59).
    set("customerPhone", normalizePhone(record.customerPhone) ?? record.customerPhone);
    set("customerContact", record.customerContact);
    set("deliveryCountry", record.deliveryCountry);
    set("deliveryRegion", record.deliveryRegion);
    set("postcode", record.postcode);
    set("deliveryCity", record.deliveryCity);
    set("plate", record.plate);
    // Le concessionnaire livreur ne fait pas partie de l'enregistrement : les
    // recherches repartent vides, et les champs dérivés avec elles.
    set("dealerSearch", undefined);
    set("dealerCodeSearch", undefined);
    set("dealerName", undefined);
    set("dealerCode", undefined);
    set("dealerAddress", undefined);
    set("brand", record.brand);
    set("model", record.model);
    set("trim", record.trim);
    set("optionPack", record.optionPack);
    set("version", record.version);
    set("vin", record.vin);
    set("advisorSearch", undefined);
    set("advisor", record.advisorId);
    set("dealership", record.dealershipId);
    set("financing", record.financing !== undefined);
    set("monthlyAmount", record.financing?.monthlyAmount);
    set("currency", record.financing?.currency);
    set("tradeIn", undefined);
    set("tradeInPlate", undefined);
    set("internalNote", undefined);
}
