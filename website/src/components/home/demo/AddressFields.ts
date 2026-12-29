/**
 * The field map of the demo form. Every field the twenty days ever declare is
 * listed; `assembleForm` only creates the ones that exist on a given day.
 */
export type AddressFields = {
    role: string;
    mode: string;
    submitDelay: string;
    country: string;
    postcode: string;
    city: string;
    complement: string;
};

/** The fields the screen renders, in display order. */
export const VISIBLE_FIELDS = ["country", "postcode", "city", "complement"] as const;
export type VisibleField = (typeof VISIBLE_FIELDS)[number];
