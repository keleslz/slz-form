/** `06 12 34 56 78` → `0612345678` : les séparateurs tombent à la saisie, la règle juge le reste. */
export function parsePhone(typed: string): string {
    return typed.replace(/[\s.\-()]/g, "");
}
