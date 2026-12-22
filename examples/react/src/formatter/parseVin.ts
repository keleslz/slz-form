/** Saisie d'un VIN : majuscules, sans espace, 17 caractères au plus ; la clé de contrôle est jugée par la règle (B61). */
export function parseVin(typed: string): string {
    return typed.toUpperCase().replace(/\s/g, "").slice(0, 17);
}
