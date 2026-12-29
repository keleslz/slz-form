import type { VisibleField } from "./AddressFields";

/** What the reader typed survives a change of day: the next form starts from it. */
export type KeptValues = Readonly<Record<VisibleField, { readonly value: string | undefined; readonly touched: boolean }>>;

export const NOTHING_KEPT: KeptValues = {
    country: { value: undefined, touched: false },
    postcode: { value: undefined, touched: false },
    city: { value: undefined, touched: false },
    complement: { value: undefined, touched: false },
};
