import { COUNTRY_OPTIONS } from "../fields";
import { loadOptions } from "../orderBehaviors";

/** La seule liste statique du formulaire, posée comme les autres : par une réaction. */
export const loadCountryOptions = loadOptions({ field: "deliveryCountry", fetch: () => Promise.resolve(COUNTRY_OPTIONS) });
