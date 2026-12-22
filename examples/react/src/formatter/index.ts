/**
 * Mise en forme pure, partagée par les deux vues. Aucun état : des fonctions
 * sur des chaînes, une par fichier.
 *
 * - `parse*` et `trimValue` : le `parse` d'un champ, ce qui est **stocké** à
 *   partir de la frappe ;
 * - `format*` : ce que la vue **affiche** à partir de la valeur stockée ;
 * - `compactPlate`, `normalizePhone` : les normalisations que le chargement et
 *   l'envoi appliquent aussi (B59, B60).
 *
 * Les règles ne mettent rien en forme : elles jugent la valeur stockée.
 */
export { compactPlate } from "./compactPlate";
export { formatPhone } from "./formatPhone";
export { formatPlate } from "./formatPlate";
export { normalizePhone } from "./normalizePhone";
export { parsePhone } from "./parsePhone";
export { parsePlate } from "./parsePlate";
export { parseVin } from "./parseVin";
export { trimValue } from "./trimValue";
