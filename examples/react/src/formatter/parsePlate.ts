import { compactPlate } from "./compactPlate";

/** Saisie d'une plaque : lettres, chiffres et tirets, 9 caractères au plus, stockée compacte (B62). */
export function parsePlate(typed: string): string {
    return compactPlate(typed.replace(/[^A-Za-z0-9-]/g, "").slice(0, 9));
}
